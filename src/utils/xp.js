import { db } from '../firebase'
import { doc, getDoc, updateDoc, increment, runTransaction } from 'firebase/firestore'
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
 * Registra o check-in diário com trava transacional (item C): a transação
 * lê o documento do usuário e ABORTA (sem escrever nada) se
 * `dataUltimoCheckin` já for hoje. Isso fecha a brecha do updateDoc
 * incondicional, que permitia 2 check-ins no mesmo dia quando a segunda
 * tentativa acontecia antes do snapshot atualizar o estado local.
 *
 * Também limpa `metasConcluidasHoje` quando é a primeira ação do dia
 * (item A.5), para o array do dia anterior não bloquear as metas de hoje.
 *
 * @param {string} uid
 * @param {string} urlFoto - URL da foto do check-in (Firebase Storage)
 * @returns {Promise<{ sucesso: boolean, jaFeitoHoje?: boolean, erro?: string }>}
 */
export async function executarCheckinDiario(uid, urlFoto) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado' }

  const hoje = todayISO()
  const ontem = yesterdayISO()

  try {
    const resultado = await runTransaction(db, async (txn) => {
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
      const novoStreak =
        dados.dataUltimoCheckin === ontem ? (dados.streak || 0) + 1 : 1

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
      })

      return { sucesso: true }
    })

    return resultado
  } catch (err) {
    console.error('Erro ao registrar check-in:', err)
    return { sucesso: false, erro: 'Erro ao processar o check-in. Tente novamente.' }
  }
}
