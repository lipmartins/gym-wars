import { db } from '../firebase'
import { doc, runTransaction } from 'firebase/firestore'
import { todayISO } from '../lib/constants'
import { semanaId, registrarAcaoSemanal } from './desafios'
import { incrementosXp } from './xp'

// Missão semanal da IA (14 dez 2026): a IA propõe (título/descrição),
// o atleta aceita e ela fica salva em users/{uid}.missaoSemanalIA
// { titulo, descricao, semana, aceitaEm, concluidaSemana }.
//
// XP: fixo no app, 30 — dentro do teto de +50 por escrita das regras
// (mesmo valor do duelo). Nunca vem do modelo. Conclusão atômica via
// transação, uma vez por semana: `concluidaSemana` é preservado ao
// aceitar uma missão nova na mesma semana, então trocar de missão não
// libera um segundo pagamento. (Como todo XP do app hoje, repetir
// escritas no console continua limitado só pelo teto por escrita —
// fechar de vez exige Cloud Functions/Blaze.)
//
// A escrita do campo exige a regra publicada com `missaoSemanalIA` na
// allowlist de updateProprio (firestore.rules). Sem ela, aceitar/
// concluir falha com permissão negada e a tela avisa — nada quebra.
export const MISSAO_SEMANAL_IA_XP = 30

export function missaoSemanalAtiva(usuarioDados) {
  const m = usuarioDados?.missaoSemanalIA
  if (!m || typeof m !== 'object') return null
  if (m.semana !== semanaId()) return null
  return m
}

export function missaoSemanalConcluida(usuarioDados) {
  return usuarioDados?.missaoSemanalIA?.concluidaSemana === semanaId()
}

export async function aceitarMissaoSemanalIA(uid, missao) {
  if (!uid || !missao?.titulo || !missao?.descricao) {
    return { sucesso: false, erro: 'Missão inválida.' }
  }
  try {
    await runTransaction(db, async (txn) => {
      const ref = doc(db, 'users', uid)
      const snap = await txn.get(ref)
      if (!snap.exists()) throw new Error('Perfil não encontrado.')
      const anterior = snap.data().missaoSemanalIA || {}
      txn.update(ref, {
        missaoSemanalIA: {
          titulo: String(missao.titulo).slice(0, 80),
          descricao: String(missao.descricao).slice(0, 300),
          semana: semanaId(),
          aceitaEm: todayISO(),
          // Preserva a trava de pagamento da semana.
          concluidaSemana: anterior.concluidaSemana || null,
        },
      })
    })
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao aceitar missão semanal da IA:', err)
    return { sucesso: false, erro: 'Não consegui salvar a missão. Tente novamente.' }
  }
}

export async function concluirMissaoSemanalIA(uid) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado.' }
  try {
    const resultado = await runTransaction(db, async (txn) => {
      const ref = doc(db, 'users', uid)
      const snap = await txn.get(ref)
      if (!snap.exists()) return { sucesso: false, erro: 'Perfil não encontrado.' }
      const dados = snap.data()
      const m = dados.missaoSemanalIA
      if (!m || m.semana !== semanaId()) return { sucesso: false, erro: 'Nenhuma missão ativa nesta semana.' }
      if (m.concluidaSemana === semanaId()) return { sucesso: false, jaConcluida: true }
      txn.update(ref, {
        missaoSemanalIA: { ...m, concluidaSemana: semanaId() },
        ...incrementosXp(MISSAO_SEMANAL_IA_XP, dados),
        dataUltimaAtividade: todayISO(),
        ...(dados.dataUltimaAtividade !== todayISO() ? { metasConcluidasHoje: [] } : {}),
      })
      return { sucesso: true, xpGanho: MISSAO_SEMANAL_IA_XP }
    })
    if (resultado.sucesso) {
      registrarAcaoSemanal(uid, { checkins: 0, xp: MISSAO_SEMANAL_IA_XP }).catch(() => {})
    }
    return resultado
  } catch (err) {
    console.error('Erro ao concluir missão semanal da IA:', err)
    return { sucesso: false, erro: 'Não consegui concluir a missão. Tente novamente.' }
  }
}
