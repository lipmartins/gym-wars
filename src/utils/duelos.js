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
  orderBy,
  limit,
  runTransaction,
} from 'firebase/firestore'
import { lerDesafioSemana, semanaId, registrarAcaoSemanal } from './desafios'
import { concederXp } from './xp'
import { notificarDuelo } from './notificacoes'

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

// Bônus de XP concedido ao vencedor quando o duelo é encerrado.
export const BONUS_VENCEDOR_DUELO = 30

export const STATUS_DUELO = {
  PENDENTE: 'pendente',
  ACEITO: 'aceito',
  RECUSADO: 'recusado',
  ENCERRADO: 'encerrado',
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
    if (existenteSnap.exists()) {
      const existente = existenteSnap.data()
      if (existente.status === STATUS_DUELO.PENDENTE || existente.status === STATUS_DUELO.ACEITO) {
        return {
          sucesso: false,
          erro: 'Já existe um duelo ativo com este amigo nesta semana.',
          dueloId,
        }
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

    await setDoc(ref, {
      desafiadorUid,
      desafiadoUid,
      semanaId: idSemana,
      status: STATUS_DUELO.PENDENTE,
      vencedorUid: null,
      criadoEm: new Date().toISOString(),
    })

    // Notificação instantânea para o desafiado (fire-and-forget)
    const nomeDesafiador = await buscarNomeUsuario(desafiadorUid)
    notificarDuelo(desafiadoUid, {
      titulo: `${nomeDesafiador} te desafiou para um duelo!`,
      texto: 'Quem ganhar mais XP nesta semana vence o duelo e leva +30 XP de bônus. Aceite o desafio!',
      origemId: dueloId,
      chaveUnica: `duelo_convite_${dueloId}`,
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
        : 'Você pode desafiá-lo novamente na próxima semana.',
      origemId: dueloId,
      chaveUnica: `duelo_resposta_${dueloId}`,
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
// vencedorUid ainda for null. A marcação de encerrado acontece numa
// transação, antes da concessão do bônus, para que uma segunda
// chamada nunca conceda o bônus duas vezes.
//
// Só o VENCEDOR pode encerrar (quando há vencedor): o bônus é
// creditado no perfil do vencedor, e com as regras novas só o próprio
// usuário pode escrever no próprio perfil — se o perdedor encerrasse
// primeiro, o bônus seria bloqueado e se perderia. Nesse caso a
// função devolve erro sem marcar o duelo como encerrado, para o
// vencedor encerrar quando abrir o app. Empate não tem bônus, então
// qualquer participante pode encerrar.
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

      // Só o vencedor encerra (quando há vencedor): o bônus é creditado
      // no perfil dele e só ele pode escrever no próprio perfil. Se quem
      // chama for o perdedor, não marca como encerrado — o vencedor
      // encerra quando abrir o app. Empate não tem bônus, então qualquer
      // participante pode encerrar.
      if (vencedorUid && vencedorUid !== uid) {
        return { sucesso: false, erro: 'Só o vencedor pode encerrar o duelo e receber o bônus.' }
      }

      txn.update(ref, { status: STATUS_DUELO.ENCERRADO, vencedorUid })

      return {
        sucesso: true,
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

    // Bônus do vencedor (+30 XP). Fora da transação porque concederXp
    // e registrarAcaoSemanal fazem suas próprias escritas; o duelo já
    // está marcado como encerrado, então uma nova chamada não repete
    // o bônus.
    if (encerrado.vencedorUid) {
      const resultado = await concederXp(encerrado.vencedorUid, BONUS_VENCEDOR_DUELO)
      if (!resultado.sucesso) {
        console.error('Duelo encerrado, mas o bônus de XP falhou:', resultado.erro)
      }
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
      : `${nomeVencedor} venceu o duelo com ${Math.max(encerrado.xpDesafiador, encerrado.xpDesafiado)} XP na semana e levou +${BONUS_VENCEDOR_DUELO} XP de bônus!`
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

// Lista todos os duelos do usuário (como desafiador ou como desafiado),
// do mais recente para o mais antigo. Limitado a 20 por lado: o app só
// usa os duelos ativos da semana e o histórico recente.
export async function listarDuelosDoUsuario(uid) {
  if (!uid) return []
  try {
    const [comoDesafiador, comoDesafiado] = await Promise.all([
      getDocs(
        query(
          collection(db, 'duelos'),
          where('desafiadorUid', '==', uid),
          orderBy('criadoEm', 'desc'),
          limit(20)
        )
      ),
      getDocs(
        query(
          collection(db, 'duelos'),
          where('desafiadoUid', '==', uid),
          orderBy('criadoEm', 'desc'),
          limit(20)
        )
      ),
    ])
    const todos = [...comoDesafiador.docs, ...comoDesafiado.docs].map((d) => ({
      id: d.id,
      ...d.data(),
    }))
    // As duas consultas já vêm ordenadas; a mesclagem reordena
    todos.sort((a, b) => String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')))
    return todos
  } catch (err) {
    console.error('Erro ao listar duelos:', err)
    return []
  }
}
