import { db } from '../firebase'
import {
  arrayUnion,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { notificarConviteGrupo } from './notificacoes'

// Convites de clã: o líder convida, o convidado aceita ou recusa.
// Antes o líder adicionava direto (sem aceite). O convite é o doc
// `convites_cla/{grupoId}_{convidadoUid}` (id determinístico — dedupe):
//   grupoId, grupoNome, convidadoUid, convidadoPor, criadoEm, status
// Status: 'pendente' | 'aceito' | 'recusado' | 'cancelado'.
//
// Aceitar é em 2 passos (mesma limitação dos resgates de convite — sem
// Cloud Function não há como amarrar as duas escritas): (1) status ->
// 'aceito'; (2) o próprio convidado se adiciona a `membros` (as regras
// só permitem auto-adição com convite aceito). Se (2) falhar, o convite
// continua 'aceito' e a tela mostra "Entrar no clã" para tentar de novo.

export function idConviteCla(grupoId, convidadoUid) {
  return `${grupoId}_${convidadoUid}`
}

export async function convidarParaCla({ grupo, convidadoUid, convidadoPorUid, convidadoPorNome = null }) {
  if (!grupo?.id || !convidadoUid || !convidadoPorUid) return { sucesso: false, erro: 'Dados inválidos.' }
  if (grupo.criadorUid !== convidadoPorUid) return { sucesso: false, erro: 'Só o líder do clã pode convidar.' }
  if (convidadoUid === convidadoPorUid) return { sucesso: false, erro: 'Você já faz parte do clã.' }
  if (Array.isArray(grupo.membros) && grupo.membros.includes(convidadoUid)) {
    return { sucesso: false, erro: 'Essa pessoa já faz parte do clã.' }
  }
  const conviteId = idConviteCla(grupo.id, convidadoUid)
  try {
    const existente = await getDoc(doc(db, 'convites_cla', conviteId))
    const statusExistente = existente.exists() ? existente.data()?.status : null
    if (statusExistente === 'pendente') {
      return { sucesso: false, jaEnviado: true, erro: 'Convite já enviado — aguardando resposta.' }
    }
    const agora = new Date().toISOString()
    if (existente.exists()) {
      // Re-convite (recusado/cancelado, ou 'aceito' de quem saiu/foi
      // removido e o convite não foi apagado): o doc determinístico já
      // existe, então setDoc viraria update e era negado pelas regras
      // — o re-convite nunca chegava. Agora é update explícito da
      // transição status -> 'pendente' (as regras permitem essa
      // transição só ao convidante/líder original).
      await updateDoc(doc(db, 'convites_cla', conviteId), {
        grupoNome: grupo.nome,
        convidadoPor: convidadoPorUid,
        criadoEm: agora,
        status: 'pendente',
      })
    } else {
      await setDoc(doc(db, 'convites_cla', conviteId), {
        grupoId: grupo.id,
        grupoNome: grupo.nome,
        convidadoUid,
        convidadoPor: convidadoPorUid,
        criadoEm: agora,
        status: 'pendente',
      })
    }
    // Aviso ao convidado (best-effort: uma falha aqui não desfaz o convite).
    // Helper próprio (tipo 'convite_grupo', rota 'grupos' ao tocar).
    // No re-convite a chave leva sufixo para o aviso não ser engolido
    // pelo dedupe da notificação do convite anterior.
    await notificarConviteGrupo(
      convidadoUid, grupo.nome, grupo.id, convidadoPorNome,
      existente.exists() ? Date.now() : null
    ).catch((err) => console.error('Erro ao notificar convite de clã:', err))
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao convidar para o clã:', err)
    return { sucesso: false, erro: 'Não foi possível enviar o convite.' }
  }
}

export async function responderConviteCla({ convite, aceitar, uid }) {
  // aceitar: true = entrar no clã; false = recusar.
  if (!convite?.id || !uid) return { sucesso: false, erro: 'Dados inválidos.' }
  if (convite.convidadoUid !== uid) return { sucesso: false, erro: 'Este convite não é seu.' }
  if (convite.status === 'recusado' || convite.status === 'cancelado') {
    return { sucesso: false, erro: 'Este convite já foi respondido.' }
  }
  if (!aceitar && convite.status === 'aceito') {
    return { sucesso: false, erro: 'Você já aceitou este convite.' }
  }
  let marcouAceito = convite.status === 'aceito'
  try {
    if (!aceitar) {
      await updateDoc(doc(db, 'convites_cla', convite.id), { status: 'recusado' })
      return { sucesso: true, recusado: true }
    }
    // Aceitar: marca o convite e entra no clã (auto-adição).
    if (convite.status === 'pendente') {
      await updateDoc(doc(db, 'convites_cla', convite.id), { status: 'aceito' })
      marcouAceito = true
    }
    await updateDoc(doc(db, 'grupos', convite.grupoId), {
      membros: arrayUnion(uid),
    })
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao responder convite de clã:', err)
    // Convite aceito mas entrada falhou: a tela mostra "Entrar no clã"
    // para tentar de novo (o convite continua 'aceito').
    return {
      sucesso: false,
      aceitoSemEntrar: aceitar && marcouAceito,
      erro: aceitar
        ? 'Convite aceito, mas não foi possível entrar no clã agora. Toque em "Entrar no clã" para tentar de novo.'
        : 'Não foi possível recusar agora. Tente novamente.',
    }
  }
}

export async function cancelarConviteCla({ convite, uid }) {
  if (!convite?.id || !uid) return { sucesso: false, erro: 'Dados inválidos.' }
  if (convite.convidadoPor !== uid) return { sucesso: false, erro: 'Só quem convidou pode cancelar.' }
  if (convite.status !== 'pendente') return { sucesso: false, erro: 'Este convite já foi respondido.' }
  try {
    await updateDoc(doc(db, 'convites_cla', convite.id), { status: 'cancelado' })
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao cancelar convite de clã:', err)
    return { sucesso: false, erro: 'Não foi possível cancelar agora.' }
  }
}

// Invalida o convite de quem saiu/foi removido do clã: apaga o doc
// convites_cla/{grupoId}_{uid}. Sem isso, o convite 'aceito' antigo
// continuava válido e a pessoa podia se readicionar a `membros`
// sozinha (auto-adição com convite aceito), mesmo depois de removida.
// Best-effort: devolve false se as regras negarem o delete (nesse caso
// o re-convite do líder reseta o doc para 'pendente' — ver
// convidarParaCla — mas a auto-readmissão continua possível até a
// regra permitir o delete ao líder e ao próprio convidado).
export async function invalidarConviteCla({ grupoId, uid }) {
  if (!grupoId || !uid) return false
  try {
    await deleteDoc(doc(db, 'convites_cla', idConviteCla(grupoId, uid)))
    return true
  } catch (err) {
    console.error('Erro ao invalidar convite de clã:', err)
    return false
  }
}
