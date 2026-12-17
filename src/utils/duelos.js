import { db, auth } from '../firebase'
import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  where,
  updateDoc,
  runTransaction,
} from 'firebase/firestore'
import { lerDesafioSemana, semanaId, registrarAcaoSemanal } from './desafios'
import { incrementosXp } from './xp'
import { notificarDuelo } from './notificacoes'

// As constantes moram em utils/duelosConstantes.js (o popup de
// convite, na abertura do app, só precisa delas); reexportadas daqui
// para quem já importava de duelos.js.
import { BONUS_VENCEDOR_DUELO, STATUS_DUELO, resultadoParaMostrar } from './duelosConstantes'
export { BONUS_VENCEDOR_DUELO, STATUS_DUELO, resultadoParaMostrar }

// Duelos 1x1 semanais (segunda a domingo): quem ganhar mais XP na
// semana vence. O XP semanal de cada um já é acumulado em
// `desafios_semanais/{segunda-feira}` (ver src/utils/desafios.js),
// então o placar do duelo é só uma leitura desse documento.
//
// Modelo de dados: coleção top-level `duelos`, um documento por duelo:
//   {
//     desafiadorUid: string,  // quem enviou o desafio
//     desafiadoUid: string,   // quem recebeu o desafio
//     semanaId: string,       // 'YYYY-MM-DD' da segunda-feira da semana
//     status: 'pendente' | 'aceito' | 'recusado' | 'encerrado',
//     vencedorUid: string | null,
//     criadoEm: string,       // ISO (mesmo padrão do resto do app)
//   }

// Duelo vencido: a semana dele (segunda-feira em semanaId, ISO) já
// ficou para trás. Comparação de string funciona porque o formato é
// YYYY-MM-DD. Pendente vencido expira; aceito vencido encerra.
export function dueloVencido(duelo, idSemanaAtual = semanaId(new Date())) {
  return Boolean(duelo?.semanaId) && duelo.semanaId < idSemanaAtual
}

function nomeExibicao(usuario) {
  if (!usuario) return 'Um atleta'
  return usuario.nickname || usuario.nome || 'Um atleta'
}

async function buscarNomeUsuario(uid) {
  try {
    const snap = await getDoc(doc(db, 'users', uid))
    if (!snap.exists()) return 'Um atleta'
    return nomeExibicao(snap.data())
  } catch (err) {
    console.error('Erro ao buscar nome do usuário:', err)
    return 'Um atleta'
  }
}

// Procura um duelo ativo (pendente ou aceito) entre dois usuários na
// semana informada, em qualquer direção (A desafiou B ou B desafiou A).
// Devolve o duelo encontrado (com id) ou null.
export async function buscarDueloAtivo(uidA, uidB, idSemana = semanaId(new Date())) {
  if (!uidA || !uidB || uidA === uidB) return null
  try {
    const [ida, volta] = await Promise.all([
      getDocs(
        query(
          collection(db, 'duelos'),
          where('desafiadorUid', '==', uidA),
          where('desafiadoUid', '==', uidB),
          where('semanaId', '==', idSemana)
        )
      ),
      getDocs(
        query(
          collection(db, 'duelos'),
          where('desafiadorUid', '==', uidB),
          where('desafiadoUid', '==', uidA),
          where('semanaId', '==', idSemana)
        )
      ),
    ])
    const ativos = [...ida.docs, ...volta.docs]
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((d) => d.status === STATUS_DUELO.PENDENTE || d.status === STATUS_DUELO.ACEITO)
    return ativos[0] || null
  } catch (err) {
    console.error('Erro ao buscar duelo ativo:', err)
    return null
  }
}

// AL-5 (scan 10/12/2026): id DETERMINÍSTICO por par/semana —
// `semana_uidA_uidB` (uids em ordem alfabética). Duas criações
// simultâneas do mesmo par na mesma semana caem no MESMO documento
// (setDoc no mesmo id), em vez de criarem N duelos — e a unicidade
// "1 duelo ativo por par/semana" deixa de depender só de
// leitura-antes-escrita. A trava definitiva precisa estar nas regras
// (o grupo de regras valida o formato do id); por escrita direta no
// console ainda dá para criar duelos com id aleatório.
export function dueloIdDeterministico(uidA, uidB, idSemana) {
  const [primeiro, segundo] = [uidA, uidB].sort()
  return `${idSemana}_${primeiro}_${segundo}`
}

// Cria um duelo pendente para a semana atual e notifica o desafiado.
// Não permite desafiar a si mesmo nem criar um segundo duelo ativo
// com o mesmo amigo na mesma semana. Só quem está logado pode desafiar
// como si mesmo (AL-5: o chamador precisa ser participante).
export async function desafiarAmigo(desafiadorUid, desafiadoUid) {
  if (!desafiadorUid || !desafiadoUid) {
    return { sucesso: false, erro: 'Usuário não autenticado.' }
  }
  if (auth.currentUser?.uid !== desafiadorUid) {
    return { sucesso: false, erro: 'Só você pode enviar desafios como você.' }
  }
  if (desafiadorUid === desafiadoUid) {
    return { sucesso: false, erro: 'Você não pode desafiar a si mesmo.' }
  }

  const idSemana = semanaId(new Date())
  // Id determinístico: o mesmo par/semana sempre gera o mesmo doc.
  const dueloId = dueloIdDeterministico(desafiadorUid, desafiadoUid, idSemana)
  const ref = doc(db, 'duelos', dueloId)

  try {
    // Se já existe um duelo ativo com esse id, não cria outro.
    const existenteSnap = await getDoc(ref)
    const existente = existenteSnap.exists() ? existenteSnap.data() : null
    if (existente && (existente.status === STATUS_DUELO.PENDENTE || existente.status === STATUS_DUELO.ACEITO)) {
      return {
        sucesso: false,
        erro: 'Já existe um duelo ativo com este amigo nesta semana.',
        dueloId,
      }
    }
    // Defesa extra: duelos legados com id aleatório do mesmo par/semana.
    const existenteLegado = await buscarDueloAtivo(desafiadorUid, desafiadoUid, idSemana)
    if (existenteLegado && existenteLegado.id !== dueloId) {
      return {
        sucesso: false,
        erro: 'Já existe um duelo ativo com este amigo nesta semana.',
        dueloId: existenteLegado.id,
      }
    }

    const agora = new Date().toISOString()
    if (existente) {
      // Re-desafio após recusa: o doc determinístico já existe, então
      // setDoc viraria update e era negado — o novo desafio nunca
      // chegava. Agora é update explícito recusado -> pendente (as
      // regras permitem essa transição só ao desafiador original;
      // quem recusou não reabre o duelo invertendo os papéis).
      if (existente.desafiadorUid !== desafiadorUid) {
        return {
          sucesso: false,
          erro: 'Este duelo foi recusado nesta semana. Só quem desafiou pode desafiar novamente.',
          dueloId,
        }
      }
      await updateDoc(ref, {
        status: STATUS_DUELO.PENDENTE,
        vencedorUid: null,
        criadoEm: agora,
      })
    } else {
      await setDoc(ref, {
        desafiadorUid,
        desafiadoUid,
        semanaId: idSemana,
        status: STATUS_DUELO.PENDENTE,
        vencedorUid: null,
        criadoEm: agora,
      })
    }

    // Notificação instantânea para o desafiado (fire-and-forget).
    // No re-desafio a chave leva sufixo: reusar a chave do convite
    // anterior faria o dedupe engolir o aviso novo.
    const nomeDesafiador = await buscarNomeUsuario(desafiadorUid)
    notificarDuelo(desafiadoUid, {
      titulo: `${nomeDesafiador} te desafiou para um duelo!`,
      texto: 'Quem ganhar mais XP nesta semana vence o duelo e leva +30 XP de bônus. Aceite o desafio!',
      origemId: dueloId,
      chaveUnica: existente ? `duelo_convite_${dueloId}_${Date.now()}` : `duelo_convite_${dueloId}`,
    }).catch((err) => console.error('Erro ao notificar desafio de duelo:', err))

    return { sucesso: true, dueloId }
  } catch (err) {
    console.error('Erro ao criar duelo:', err)
    return { sucesso: false, erro: 'Erro ao enviar o desafio. Tente novamente.' }
  }
}

// Responde a um convite de duelo. Só o desafiado pode responder, e
// só enquanto o duelo estiver pendente.
export async function responderDuelo(dueloId, uid, aceitar) {
  if (!dueloId || !uid) {
    return { sucesso: false, erro: 'Usuário não autenticado.' }
  }
  // AL-5: o uid informado precisa ser o usuário logado — sem isso, um
  // chamador poderia responder duelos em nome de outro usuário.
  if (auth.currentUser?.uid !== uid) {
    return { sucesso: false, erro: 'Só você pode responder desafios como você.' }
  }

  try {
    const ref = doc(db, 'duelos', dueloId)
    const snap = await getDoc(ref)
    if (!snap.exists()) {
      return { sucesso: false, erro: 'Duelo não encontrado.' }
    }
    const duelo = snap.data()

    if (duelo.desafiadoUid !== uid) {
      return { sucesso: false, erro: 'Só quem recebeu o desafio pode respondê-lo.' }
    }
    if (duelo.status !== STATUS_DUELO.PENDENTE) {
      return { sucesso: false, erro: 'Este duelo já foi respondido.' }
    }
    // Aceite fora da semana do duelo não vale: a disputa é o XP
    // daquela semana (segunda a domingo); aceitar depois da virada
    // criaria um duelo já vencido/encerrável. Recusar continua
    // permitido para limpar o convite.
    if (aceitar && duelo.semanaId !== semanaId(new Date())) {
      return {
        sucesso: false,
        erro: 'A semana deste duelo já terminou, não dá mais para aceitar. Peça um novo desafio nesta semana.',
      }
    }

    const novoStatus = aceitar ? STATUS_DUELO.ACEITO : STATUS_DUELO.RECUSADO
    await updateDoc(ref, { status: novoStatus })

    // Avisa o desafiador do resultado (fire-and-forget)
    const nomeDesafiado = await buscarNomeUsuario(uid)
    notificarDuelo(duelo.desafiadorUid, {
      titulo: aceitar
        ? `${nomeDesafiado} aceitou seu duelo!`
        : `${nomeDesafiado} recusou seu duelo.`,
      texto: aceitar
        ? 'O duelo começou! Quem ganhar mais XP nesta semana vence e leva +30 XP de bônus.'
        : 'Você pode desafiá-lo novamente quando quiser.',
      origemId: dueloId,
      chaveUnica: `duelo_resposta_${dueloId}_${Date.now()}`,
    }).catch((err) => console.error('Erro ao notificar resposta do duelo:', err))

    return { sucesso: true, status: novoStatus }
  } catch (err) {
    console.error('Erro ao responder duelo:', err)
    return { sucesso: false, erro: 'Erro ao responder o desafio. Tente novamente.' }
  }
}

// Lê o placar do duelo: o XP da semana de cada participante, lido do
// documento da semana em `desafios_semanais`. Devolve também quem está
// na frente (null em caso de empate).
export async function placarDuelo(duelo) {
  if (!duelo) return null
  const desafio = await lerDesafioSemana(duelo.semanaId)
  const participantes = desafio?.participantes || {}
  const xpDesafiador = participantes[duelo.desafiadorUid]?.xp || 0
  const xpDesafiado = participantes[duelo.desafiadoUid]?.xp || 0
  return {
    semanaId: duelo.semanaId,
    xpDesafiador,
    xpDesafiado,
    checkinsDesafiador: participantes[duelo.desafiadorUid]?.checkins || 0,
    checkinsDesafiado: participantes[duelo.desafiadoUid]?.checkins || 0,
    liderUid:
      xpDesafiador === xpDesafiado
        ? null
        : xpDesafiador > xpDesafiado
          ? duelo.desafiadorUid
          : duelo.desafiadoUid,
  }
}

// Encerra um duelo quando a semana dele termina: compara o XP semanal
// dos dois, define o vencedor e concede +30 XP de bônus ao vencedor
// (no XP total/temporada e nos totais da semana, via concederXp +
// registrarAcaoSemanal). Em caso de empate, ninguém leva o bônus.
//
// Idempotente: só encerra se o status ainda for 'aceito' e o
// vencedorUid ainda for null. A marcação de encerrado E o crédito do
// bônus acontecem na MESMA transação, para o bônus nunca se perder
// (encerrado sem crédito) nem ser concedido duas vezes.
//
// Qualquer participante pode encerrar. O bônus só é creditado na hora
// se quem encerra é o vencedor (só ele escreve no próprio perfil); se
// o perdedor encerrar primeiro, o duelo fecha com bonusCreditado=false
// e o vencedor resgata ao abrir o app (resgatarBonusDuelo).
export async function encerrarDuelo(dueloId, uid) {
  if (!dueloId) {
    return { sucesso: false, erro: 'Duelo não informado.' }
  }
  if (!uid) {
    return { sucesso: false, erro: 'Usuário não autenticado.' }
  }
  // AL-5: o uid informado precisa ser o usuário logado.
  if (auth.currentUser?.uid !== uid) {
    return { sucesso: false, erro: 'Só você pode encerrar duelos como você.' }
  }

  try {
    const ref = doc(db, 'duelos', dueloId)

    const encerrado = await runTransaction(db, async (txn) => {
      const snap = await txn.get(ref)
      if (!snap.exists()) {
        return { sucesso: false, erro: 'Duelo não encontrado.' }
      }
      const duelo = snap.data()

      // AL-5: só um PARTICIPANTE do duelo pode encerrá-lo. Antes, a
      // função só checava a trava do vencedor dentro da transação —
      // qualquer usuário logado podia tentar encerrar o duelo de outros.
      if (duelo.desafiadorUid !== uid && duelo.desafiadoUid !== uid) {
        return { sucesso: false, erro: 'Só os participantes podem encerrar este duelo.' }
      }

      // Idempotência: já encerrado (ou recusado) não encerra de novo
      if (duelo.status !== STATUS_DUELO.ACEITO || duelo.vencedorUid !== null) {
        return { sucesso: false, erro: 'Este duelo já foi encerrado.' }
      }

      // Só encerra depois que a semana do duelo acabou
      if (duelo.semanaId === semanaId(new Date())) {
        return { sucesso: false, erro: 'A semana deste duelo ainda não terminou.' }
      }

      const desafioSnap = await txn.get(doc(db, 'desafios_semanais', duelo.semanaId))
      const participantes = desafioSnap.exists() ? desafioSnap.data().participantes || {} : {}
      const xpDesafiador = participantes[duelo.desafiadorUid]?.xp || 0
      const xpDesafiado = participantes[duelo.desafiadoUid]?.xp || 0

      const vencedorUid =
        xpDesafiador === xpDesafiado
          ? null
          : xpDesafiador > xpDesafiado
            ? duelo.desafiadorUid
            : duelo.desafiadoUid

      // Qualquer participante encerra (17 dez 2026: antes só o vencedor
      // podia, e duelo vencido ficava 'aceito' para sempre na tela do
      // perdedor). Se quem encerra não é o vencedor, o duelo fecha com
      // bonusCreditado=false e o vencedor resgata os +30 ao abrir o app
      // (resgatarBonusDuelo) — o bônus nunca se perde nem duplica.

      // Bônus +30 NA MESMA transação do encerramento: antes o duelo
      // era marcado encerrado e o bônus vinha depois, numa escrita
      // separada — se ela falhasse, o bônus se perdia para sempre
      // (o duelo já encerrado nunca creditava de novo) e a tela
      // ainda mostrava sucesso. Agora ou os dois acontecem, ou
      // nenhum: em caso de falha nada é marcado e dá para tentar
      // de novo. bonusCreditado registra que o crédito foi feito.
      const bonusAgora = Boolean(vencedorUid) && vencedorUid === uid
      // Placar final gravado no duelo: é o que o pop-up de resultado
      // mostra aos dois (comparação lado a lado), sem reler a semana.
      const updatesDuelo = {
        status: STATUS_DUELO.ENCERRADO,
        vencedorUid,
        bonusCreditado: bonusAgora,
        xpDesafiador,
        xpDesafiado,
        checkinsDesafiador: participantes[duelo.desafiadorUid]?.checkins || 0,
        checkinsDesafiado: participantes[duelo.desafiadoUid]?.checkins || 0,
        resultadoEm: new Date().toISOString(),
        vistoPorDesafiador: false,
        vistoPorDesafiado: false,
      }
      if (bonusAgora) {
        const vencedorRef = doc(db, 'users', vencedorUid)
        const vencedorSnap = await txn.get(vencedorRef)
        if (!vencedorSnap.exists()) {
          return { sucesso: false, erro: 'Perfil do vencedor não encontrado.' }
        }
        txn.update(vencedorRef, incrementosXp(BONUS_VENCEDOR_DUELO, vencedorSnap.data()))
      }
      txn.update(ref, updatesDuelo)

      return {
        sucesso: true,
        bonusCreditado: bonusAgora,
        vencedorUid,
        empate: vencedorUid === null,
        xpDesafiador,
        xpDesafiado,
        desafiadorUid: duelo.desafiadorUid,
        desafiadoUid: duelo.desafiadoUid,
        semanaId: duelo.semanaId,
      }
    })

    if (!encerrado.sucesso) return encerrado

    // O bônus de XP já foi creditado dentro da transação acima. Aqui
    // só resta somar o bônus nos totais da semana do duelo
    // (best-effort: se falhar, o placar histórico fica sem os +30,
    // mas o XP do vencedor já está garantido).
    if (encerrado.vencedorUid && encerrado.bonusCreditado) {
      // AL-5: o bônus soma nos totais da SEMANA DO DUELO (não da semana
      // corrente, que já é outra) — para o histórico do desafio semanal
      // refletir o XP ganho na semana em que o duelo aconteceu.
      // registrarAcaoSemanal aceita a semana explícita só quando ela é
      // uma segunda-feira válida e não futura (ver utils/desafios.js).
      await registrarAcaoSemanal(
        encerrado.vencedorUid,
        { xp: BONUS_VENCEDOR_DUELO },
        { semanaId: encerrado.semanaId }
      )
    }

    // Notifica os dois do resultado (fire-and-forget)
    const [nomeVencedor] = encerrado.empate
      ? [null]
      : await Promise.all([
          buscarNomeUsuario(encerrado.vencedorUid),
        ])
    const textoResultado = encerrado.empate
      ? `Empate! Os dois fizeram ${encerrado.xpDesafiador} XP na semana. Ninguém levou o bônus.`
      : `${nomeVencedor} venceu o duelo com ${Math.max(encerrado.xpDesafiador, encerrado.xpDesafiado)} XP na semana e ${encerrado.bonusCreditado ? `levou +${BONUS_VENCEDOR_DUELO} XP de bônus!` : `leva +${BONUS_VENCEDOR_DUELO} XP de bônus ao abrir o app.`}`
    const perdedorUid = encerrado.empate
      ? null
      : encerrado.vencedorUid === encerrado.desafiadorUid
        ? encerrado.desafiadoUid
        : encerrado.desafiadorUid
    const destinos = encerrado.empate
      ? [encerrado.desafiadorUid, encerrado.desafiadoUid]
      : [encerrado.vencedorUid, perdedorUid]
    await Promise.all(
      destinos.map((uidDestino) =>
        notificarDuelo(uidDestino, {
          titulo: encerrado.empate ? 'Seu duelo terminou empatado!' : 'Resultado do seu duelo!',
          texto: textoResultado,
          origemId: dueloId,
          chaveUnica: `duelo_resultado_${dueloId}_${uidDestino}`,
        }).catch((err) => console.error('Erro ao notificar resultado do duelo:', err))
      )
    )

    return encerrado
  } catch (err) {
    console.error('Erro ao encerrar duelo:', err)
    return { sucesso: false, erro: 'Erro ao encerrar o duelo. Tente novamente.' }
  }
}


// Expira um convite pendente cuja semana já virou (ninguém respondeu).
// Qualquer participante pode expirar; sem vencedor e sem bônus.
export async function expirarDuelo(dueloId, uid) {
  if (!dueloId || !uid || auth.currentUser?.uid !== uid) {
    return { sucesso: false, erro: 'Usuário não autenticado.' }
  }
  try {
    const ref = doc(db, 'duelos', dueloId)
    return await runTransaction(db, async (txn) => {
      const snap = await txn.get(ref)
      if (!snap.exists()) return { sucesso: false, erro: 'Duelo não encontrado.' }
      const duelo = snap.data()
      if (duelo.desafiadorUid !== uid && duelo.desafiadoUid !== uid) {
        return { sucesso: false, erro: 'Só os participantes podem expirar este duelo.' }
      }
      if (duelo.status !== STATUS_DUELO.PENDENTE || !dueloVencido(duelo)) {
        return { sucesso: false, erro: 'Este duelo não está vencido.' }
      }
      const desafioSnap = await txn.get(doc(db, 'desafios_semanais', duelo.semanaId))
      const participantes = desafioSnap.exists() ? desafioSnap.data().participantes || {} : {}
      txn.update(ref, {
        status: STATUS_DUELO.EXPIRADO,
        vencedorUid: null,
        xpDesafiador: participantes[duelo.desafiadorUid]?.xp || 0,
        xpDesafiado: participantes[duelo.desafiadoUid]?.xp || 0,
        checkinsDesafiador: participantes[duelo.desafiadorUid]?.checkins || 0,
        checkinsDesafiado: participantes[duelo.desafiadoUid]?.checkins || 0,
        resultadoEm: new Date().toISOString(),
        vistoPorDesafiador: false,
        vistoPorDesafiado: false,
      })
      return { sucesso: true }
    })
  } catch (err) {
    console.error('Erro ao expirar duelo:', err)
    return { sucesso: false, erro: 'Erro ao expirar o duelo.' }
  }
}

// Resgata o bônus de um duelo já encerrado pelo outro participante:
// credita os +30 XP no vencedor e marca bonusCreditado na mesma
// transação (idempotente — segunda chamada não credita de novo).
export async function resgatarBonusDuelo(dueloId, uid) {
  if (!dueloId || !uid || auth.currentUser?.uid !== uid) {
    return { sucesso: false, erro: 'Usuário não autenticado.' }
  }
  try {
    const ref = doc(db, 'duelos', dueloId)
    const resgate = await runTransaction(db, async (txn) => {
      const snap = await txn.get(ref)
      if (!snap.exists()) return { sucesso: false, erro: 'Duelo não encontrado.' }
      const duelo = snap.data()
      if (duelo.status !== STATUS_DUELO.ENCERRADO || duelo.vencedorUid !== uid || duelo.bonusCreditado) {
        return { sucesso: false, erro: 'Sem bônus pendente neste duelo.' }
      }
      const vencedorRef = doc(db, 'users', uid)
      const vencedorSnap = await txn.get(vencedorRef)
      if (!vencedorSnap.exists()) return { sucesso: false, erro: 'Perfil não encontrado.' }
      txn.update(vencedorRef, incrementosXp(BONUS_VENCEDOR_DUELO, vencedorSnap.data()))
      txn.update(ref, { bonusCreditado: true })
      return { sucesso: true, semanaId: duelo.semanaId }
    })
    if (resgate.sucesso) {
      await registrarAcaoSemanal(uid, { xp: BONUS_VENCEDOR_DUELO }, { semanaId: resgate.semanaId })
    }
    return resgate
  } catch (err) {
    console.error('Erro ao resgatar bônus do duelo:', err)
    return { sucesso: false, erro: 'Erro ao resgatar o bônus.' }
  }
}

// Marca o pop-up de resultado como visto pelo próprio usuário (fecha
// de verdade: sair e voltar não mostra de novo).
export async function marcarResultadoDueloVisto(duelo, uid) {
  if (!duelo?.id || !uid || auth.currentUser?.uid !== uid) return { sucesso: false }
  const campo = duelo.desafiadorUid === uid ? 'vistoPorDesafiador' : 'vistoPorDesafiado'
  try {
    await updateDoc(doc(db, 'duelos', duelo.id), { [campo]: true })
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao marcar resultado do duelo como visto:', err)
    return { sucesso: false }
  }
}

// Processa os duelos vencidos do usuário ao abrir o app/tela: pendente
// de semana passada expira, aceito de semana passada encerra (com
// vencedor pelo placar daquela semana) e bônus pendente do próprio
// usuário é resgatado. Devolve quantos foram resolvidos. Falha em um
// duelo não trava os outros.
export async function processarDuelosVencidos(uid, lista) {
  if (!uid || !Array.isArray(lista)) return 0
  let resolvidos = 0
  for (const d of lista) {
    try {
      if (d.status === STATUS_DUELO.PENDENTE && dueloVencido(d)) {
        if ((await expirarDuelo(d.id, uid)).sucesso) resolvidos += 1
      } else if (d.status === STATUS_DUELO.ACEITO && dueloVencido(d)) {
        if ((await encerrarDuelo(d.id, uid)).sucesso) resolvidos += 1
      } else if (
        d.status === STATUS_DUELO.ENCERRADO &&
        d.vencedorUid === uid &&
        !d.bonusCreditado
      ) {
        if ((await resgatarBonusDuelo(d.id, uid)).sucesso) resolvidos += 1
      }
    } catch (err) {
      console.error('Erro ao processar duelo vencido:', err)
    }
  }
  return resolvidos
}

// Lista todos os duelos do usuário (como desafiador ou como desafiado),
// do mais recente para o mais antigo.
// SEM orderBy na consulta: where + orderBy em outro campo exige índice
// composto no Firestore; sem o índice criado, a consulta falhava com
// FAILED_PRECONDITION, o catch devolvia [] e o duelo aceito ficava
// invisível em Perfil > Duelos (e o botão Desafiar nunca desabilitava).
// Um where por consulta usa o índice simples automático; ordenar e
// limitar é feito no cliente.
export async function listarDuelosDoUsuario(uid) {
  if (!uid) return []
  try {
    const [comoDesafiador, comoDesafiado] = await Promise.all([
      getDocs(
        query(
          collection(db, 'duelos'),
          where('desafiadorUid', '==', uid)
        )
      ),
      getDocs(
        query(
          collection(db, 'duelos'),
          where('desafiadoUid', '==', uid)
        )
      ),
    ])
    const todos = [...comoDesafiador.docs, ...comoDesafiado.docs].map((d) => ({
      id: d.id,
      ...d.data(),
    }))
    todos.sort((a, b) => String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')))
    return todos.slice(0, 40)
  } catch (err) {
    console.error('Erro ao listar duelos:', err)
    // Propaga o erro: devolver [] escondia a falha como "nenhum duelo".
    throw err
  }
}
