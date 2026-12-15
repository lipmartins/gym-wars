import { db, auth } from '../firebase'
import { doc, getDoc, setDoc, updateDoc, increment, runTransaction } from 'firebase/firestore'
import { privadoDocRef } from './perfilPrivado'
import { agoraSaoPaulo, historicoComCheckin } from './lembreteCheckin'
import { publicarPostCheckin } from './feed'
import {
  currentMonthKey,
  todayISO,
  yesterdayISO,
  CHECKIN_XP,
  CHECKIN_FORCA,
  CHECKIN_RES,
  CHECKIN_DISC,
} from '../lib/constants'

// Concessão central de XP (item A): TODA a XP do app passa por aqui
// (metas, check-in e bônus), para xp e xpTemporada nunca divergirem.
//
// O XP é somado com increment() — nunca com valor absoluto — então
// nenhuma escrita consegue zerar ou sobrescrever o XP acumulado.
// `mesTemporada` só é preenchido quando está vazio (nunca reescrito).
//
// Junto com o XP, a mesma chamada concede:
// - `moedas`: 1:1 com o XP ganho (item 7, loja com XP). A loja gasta
//   SÓ moedas — comprar nunca desconta xp/xpTemporada do ranking.
// - `xpMensal` / `mesXp`: XP do mês corrente (item 7, ligas mensais).
//   Quando `mesXp` é diferente do mês corrente, o mês reinicia com
//   valor absoluto (`xpMensal: quantidade`); senão soma com increment().

/**
 * Monta o objeto de update com os incrementos de XP, moedas e XP mensal.
 * Usado tanto pelo updateDoc de concederXp quanto dentro de transações.
 * @param {number} quantidade
 * @param {Object} [dadosUsuario] - dados atuais do documento do usuário
 *   (ou os campos necessários: mesTemporada, mesXp)
 * @returns {Object}
 */
export function incrementosXp(quantidade, dadosUsuario = {}) {
  const mesCorrente = currentMonthKey()
  const updates = {
    xp: increment(quantidade),
    xpTemporada: increment(quantidade),
    moedas: increment(quantidade),
  }
  if (!dadosUsuario.mesTemporada) {
    updates.mesTemporada = mesCorrente
  }
  // XP mensal: reinicia no primeiro ganho de um mês novo; senão acumula.
  if (dadosUsuario.mesXp !== mesCorrente) {
    updates.xpMensal = quantidade
    updates.mesXp = mesCorrente
  } else {
    updates.xpMensal = increment(quantidade)
  }
  return updates
}

/**
 * Concede XP ao usuário (xp total + xp da temporada), com increment().
 * @param {string} uid
 * @param {number} quantidade
 * @returns {Promise<{ sucesso: boolean, erro?: string }>}
 */
export async function concederXp(uid, quantidade) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }
  // Só o próprio usuário logado recebe XP por esta função — sem isso,
  // qualquer chamador poderia creditar XP em nome de outro usuário.
  if (auth.currentUser?.uid !== uid) {
    return { sucesso: false, erro: 'Só você pode receber XP como você.' }
  }
  const qtd = Number(quantidade) || 0
  if (qtd <= 0) return { sucesso: false, erro: 'Quantidade de XP inválida' }

  try {
    const userRef = doc(db, 'users', uid)
    const snap = await getDoc(userRef)
    if (!snap.exists()) return { sucesso: false, erro: 'Perfil não encontrado.' }

    await updateDoc(userRef, incrementosXp(qtd, snap.data()))
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao conceder XP:', err)
    return { sucesso: false, erro: 'Erro ao conceder XP. Tente novamente.' }
  }
}

/**
 * Valida a URL da foto do check-in (AL-8, scan 10/12/2026): a foto é
 * obrigatória só na UI, mas executarCheckinDiario aceitava qualquer
 * string — inclusive null ou URL inventada — e a gravava em
 * photoCheckinURL. Agora só aceita URL real de imagem: data:image/
 * (Base64, fallback quando o Storage não está habilitado) ou https://
 * (download URL do Firebase Storage). Nunca null nem string arbitrária.
 * @param {unknown} urlFoto
 * @returns {boolean}
 */
export function urlFotoCheckinValida(urlFoto) {
  return (
    typeof urlFoto === 'string' &&
    urlFoto.length > 0 &&
    (urlFoto.startsWith('data:image/') || urlFoto.startsWith('https://'))
  )
}

/**
 * Registra o check-in diário com trava transacional (item C): a transação
 * lê o documento do usuário e ABORTA (sem escrever nada) se
 * `dataUltimoCheckin` já for hoje. Isso fecha a brecha do updateDoc
 * incondicional, que permitia 2 check-ins no mesmo dia quando a segunda
 * tentativa acontecia antes do snapshot atualizar o estado local.
 *
 * Também limpa `metasConcluidasHoje` quando é a primeira ação do dia
 * (item A.5), para o array do dia anterior não bloquear as metas de hoje.
 *
 * AL-8 (scan 10/12/2026): `ultimoCheckinLocalizacao` (GPS do check-in)
 * agora é gravado DENTRO desta mesma transação, no documento privado
 * (users/{uid}/privado/dados — só o dono lê, ver AL-11), e não mais num
 * updateDoc separado depois da transação — antes, o campo `verificada`
 * podia ser escrito direto, fora da transação. O check-in SEM GPS
 * continua permitido (sem verificação): basta não passar `localizacao`.
 *
 * @param {string} uid
 * @param {string} urlFoto - URL da foto do check-in (Firebase Storage ou data:image/)
 * @param {{ lat: number|null, lng: number|null, verificada: boolean, distanciaM: number|null, data: string } | null} [localizacao]
 * @returns {Promise<{ sucesso: boolean, jaFeitoHoje?: boolean, escudoUsado?: boolean, erro?: string }>}
 */
export async function executarCheckinDiario(uid, urlFoto, localizacao = null) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }
  // Só o próprio usuário logado faz check-in para si.
  if (auth.currentUser?.uid !== uid) {
    return { sucesso: false, erro: 'Só você pode fazer check-in como você.' }
  }
  // AL-8: foto obrigatória e com formato válido (nunca null/arbitrária).
  if (!urlFotoCheckinValida(urlFoto)) {
    return { sucesso: false, erro: 'Foto do check-in inválida.' }
  }

  const hoje = todayISO()
  const ontem = yesterdayISO()

  // Uma tentativa da transação, com ou sem a escrita do GPS no
  // privado. Separado para permitir a repetição sem GPS abaixo.
  const tentarCheckin = (comLocalizacao) => runTransaction(db, async (txn) => {
      const userRef = doc(db, 'users', uid)
      const snap = await txn.get(userRef)

      if (!snap.exists()) {
        return { sucesso: false, erro: 'Perfil não encontrado.' }
      }

      const dados = snap.data()

      // Trava: já existe check-in hoje — não escreve nada.
      if (dados.dataUltimoCheckin === hoje) {
        return { sucesso: false, jaFeitoHoje: true }
      }

      const statusDiaAtual = (dados.historicoDias || {})[hoje]
      const historicoDias = {
        ...(dados.historicoDias || {}),
        [hoje]: statusDiaAtual === 'metas' ? 'treinou_e_metas' : 'treinou',
      }

      // Streak: +1 se o último check-in foi ontem; recomeça em 1 caso contrário.
      // FUNC-2 (escudo): se o último check-in é MAIS ANTIGO que ontem
      // (gap > 1 dia) e há escudos, o escudo é consumido e o streak
      // continua (+1) em vez de recomeçar. No PRIMEIRO check-in (sem
      // dataUltimoCheckin) nunca há consumo — não há sequência a salvar.
      const ultimoCheckin = dados.dataUltimoCheckin
      const temGap = typeof ultimoCheckin === 'string'
        && /^\d{4}-\d{2}-\d{2}$/.test(ultimoCheckin)
        && ultimoCheckin < ontem
      const escudoUsado = temGap && (dados.escudos || 0) > 0
      const novoStreak =
        dados.dataUltimoCheckin === ontem || escudoUsado
          ? (dados.streak || 0) + 1
          : 1

      // Primeira ação do dia: descarta o array de metas do dia anterior.
      const primeiraAcaoDoDia = dados.dataUltimaAtividade !== hoje

      txn.update(userRef, {
        ...incrementosXp(CHECKIN_XP, dados),
        forca: increment(CHECKIN_FORCA),
        resistencia: increment(CHECKIN_RES),
        disciplina: increment(CHECKIN_DISC),
        checkinsTotal: increment(1),
        streak: novoStreak,
        photoCheckinURL: urlFoto,
        historicoDias,
        dataUltimoCheckin: hoje,
        dataUltimaAtividade: hoje,
        ...(primeiraAcaoDoDia ? { metasConcluidasHoje: [] } : {}),
        ...(escudoUsado ? { escudos: increment(-1) } : {}),
      })

      // AL-8/AL-11: localização do check-in dentro da MESMA transação,
      // no documento privado (só o dono lê). Se não há localização
      // (sem GPS/permissão/academia), nada é gravado — o check-in vale
      // do mesmo jeito, só fica sem verificação (decisão de produto).
      if (comLocalizacao && localizacao && typeof localizacao === 'object') {
        txn.set(
          privadoDocRef(uid),
          {
            ultimoCheckinLocalizacao: {
              lat: typeof localizacao.lat === 'number' ? localizacao.lat : null,
              lng: typeof localizacao.lng === 'number' ? localizacao.lng : null,
              verificada: localizacao.verificada === true,
              distanciaM:
                typeof localizacao.distanciaM === 'number' ? localizacao.distanciaM : null,
              data: hoje,
            },
          },
          { merge: true }
        )
      }

      return { sucesso: true, escudoUsado, nickname: dados.nickname || '' }
  })

  try {
    let resultado
    try {
      resultado = await tentarCheckin(true)
    } catch (errTentativa) {
      // Se a transação com GPS foi negada pelas regras, repete UMA vez
      // sem a escrita no privado: campo legado fora do formato no
      // documento privado não pode custar o check-in/streak do dia
      // (relato de 14 dez 2026, 21:49 — permission-denied mesmo após a
      // hora sair da transação; o GPS continuava dentro). A
      // localização é informativa (verificada é booleano do cliente,
      // não prova), então o check-in sem ela vale igual.
      if (errTentativa?.code === 'permission-denied'
          && localizacao && typeof localizacao === 'object') {
        console.warn(
          'Check-in negado com GPS no privado; repetindo sem localização. Campos da escrita:',
          'xp,xpTemporada,moedas,xpMensal,forca,resistencia,disciplina,'
          + 'checkinsTotal,streak,photoCheckinURL,historicoDias,'
          + 'dataUltimoCheckin,dataUltimaAtividade,metasConcluidasHoje,'
          + 'escudos,privado.ultimoCheckinLocalizacao'
        )
        resultado = await tentarCheckin(false)
      } else {
        throw errTentativa
      }
    }

    // Lembrete inteligente: a HORA do check-in (minutos do dia em São
    // Paulo) vai para o histórico privado DEPOIS da transação, em
    // melhor esforço. É dado de padrão para o aviso no celular — nunca
    // pode derrubar o check-in: a validação do documento privado é do
    // documento inteiro, então um campo legado fora do formato negaria
    // a transação toda e o usuário perderia o dia/streak por causa de
    // um registro auxiliar (relato de 14 dez 2026, 21:38). Se falhar,
    // o próximo check-in tenta de novo; o padrão só precisa de 5 dias.
    if (resultado.sucesso) {
      // Feed semanal: o check-in vira postagem própria (segunda a
      // domingo). Melhor esforço com uma repetição, fora da transação
      // — postagem que falhar nunca derruba check-in/streak, e o id
      // determinístico impede duplicar.
      const post = {
        autorUid: uid,
        nickname: resultado.nickname,
        foto: urlFoto,
        data: hoje,
      }
      const publicado = await publicarPostCheckin(post)
      if (!publicado.sucesso) await publicarPostCheckin(post)

      try {
        const privadoSnap = await getDoc(privadoDocRef(uid))
        const dadosPrivados = privadoSnap.exists() ? privadoSnap.data() : {}
        await setDoc(
          privadoDocRef(uid),
          {
            historicoHorasCheckin: historicoComCheckin(
              dadosPrivados.historicoHorasCheckin,
              hoje,
              agoraSaoPaulo().minutos
            ),
          },
          { merge: true }
        )
      } catch (errHora) {
        console.warn('Não foi possível registrar a hora do check-in (lembrete):', errHora)
      }
    }

    return resultado
  } catch (err) {
    console.error(
      'Erro ao registrar check-in:', err,
      '| campos da escrita: xp,xpTemporada,moedas,mesXp,xpMensal,'
      + 'forca,resistencia,disciplina,checkinsTotal,streak,'
      + 'photoCheckinURL,historicoDias,dataUltimoCheckin,'
      + 'dataUltimaAtividade,metasConcluidasHoje,escudos'
      + (localizacao ? ',privado.ultimoCheckinLocalizacao' : '')
    )
    // Código do erro na mensagem: sem ele, todo erro vira o mesmo
    // texto genérico e não dá para distinguir regra negando
    // (permission-denied) de rede/App Check no relato do usuário.
    const codigo = err?.code ? ` (${err.code})` : ''
    return { sucesso: false, erro: `Erro ao processar o check-in. Tente novamente.${codigo}` }
  }
}
