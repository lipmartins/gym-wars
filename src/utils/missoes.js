import { db } from '../firebase'
import { doc, runTransaction } from 'firebase/firestore'
import { MISSOES_SURPRESA, MISSAO_XP, todayISO } from '../lib/constants'
import { registrarAcaoSemanal } from './desafios'
import { incrementosXp } from './xp'

// Missão surpresa do dia (item 4 da 4ª rodada): todo dia uma missão valendo
// XP extra, separada das metas normais (sem duplicar XP com elas).
//
// Regras garantidas aqui (fonte de verdade = Firestore, nunca localStorage):
// - Sorteio determinístico: a mesma missão para TODOS os usuários no mesmo
//   dia (índice = dia-do-ano % tamanho da lista). No dia seguinte, outra.
// - Idempotência: a conclusão é atômica via transação — a transação relê o
//   documento e aborta sem escrever nada se `missaoConcluidaEm` já for
//   hoje. Impossível ganhar o XP duas vezes no mesmo dia.
// - O XP passa pelo helper central incrementosXp() (o mesmo que concederXp
//   usa em utils/xp.js), dentro da MESMA transação que grava a conclusão:
//   ou os dois acontecem juntos, ou nenhum acontece. Chamar concederXp()
//   numa escrita separada deixaria uma janela em que a missão ficaria
//   marcada sem XP (se a 2ª escrita falhasse) ou com XP duplicado
//   (dois toques antes do snapshot atualizar) — o mesmo motivo pelo qual
//   utils/metas.js também usa transação + incrementosXp em vez de
//   concederXp() sequencial.

// Trava em memória contra toque duplo na mesma missão (enquanto a transação
// da primeira tentativa ainda não terminou). A trava definitiva é a
// transação; esta só evita disparar o mesmo write duas vezes em seguida.
const emAndamento = new Set()

/**
 * Dia do ano (1 = 1º de janeiro), em horário local.
 * @param {Date} [data=new Date()]
 * @returns {number}
 */
export function diaDoAno(data = new Date()) {
  const inicioAno = new Date(data.getFullYear(), 0, 1)
  return Math.floor((data - inicioAno) / 86400000) + 1
}

/**
 * Sorteio determinístico da missão do dia: a mesma missão para todos os
 * usuários no mesmo dia. Índice = dia-do-ano % tamanho da lista.
 * @param {Date} [data=new Date()]
 * @returns {Object} item de MISSOES_SURPRESA
 */
export function missaoDoDia(data = new Date()) {
  const indice = diaDoAno(data) % MISSOES_SURPRESA.length
  return MISSOES_SURPRESA[indice]
}

/**
 * Diz se a missão de hoje já foi concluída, lendo só o documento do usuário.
 * @param {Object} usuarioDados - doc users/{uid} (snapshot do AuthContext)
 * @returns {boolean}
 */
export function isMissaoConcluida(usuarioDados) {
  if (!usuarioDados) return false
  return usuarioDados.missaoConcluidaEm === todayISO()
}

/**
 * Conclui a missão do dia: grava `missaoConcluidaEm` (YYYY-MM-DD) e concede
 * MISSAO_XP numa única transação. Só conclui se ainda não concluída hoje.
 * @param {string} uid
 * @param {Object} usuarioDados - doc users/{uid} (snapshot do AuthContext)
 * @returns {Promise<{ sucesso: boolean, xpGanho?: number, jaConcluida?: boolean, emAndamento?: boolean, erro?: string }>}
 */
export async function concluirMissao(uid, usuarioDados) {
  if (!uid) {
    return { sucesso: false, erro: 'Usuário não autenticado' }
  }

  const hoje = todayISO()

  // Checagem rápida com o snapshot local (a transação reconfere de forma
  // definitiva; o snapshot só evita um write obviamente desnecessário).
  if (isMissaoConcluida(usuarioDados)) {
    return { sucesso: false, jaConcluida: true }
  }

  const chave = `${uid}:missao:${hoje}`
  if (emAndamento.has(chave)) {
    return { sucesso: false, emAndamento: true }
  }
  emAndamento.add(chave)

  try {
    const resultado = await runTransaction(db, async (txn) => {
      const userRef = doc(db, 'users', uid)
      const snap = await txn.get(userRef)

      if (!snap.exists()) {
        return { sucesso: false, erro: 'Perfil não encontrado.' }
      }

      const dados = snap.data()

      // Trava definitiva (dentro da transação, com dados frescos):
      // missão já concluída hoje.
      if (dados.missaoConcluidaEm === hoje) {
        return { sucesso: false, jaConcluida: true }
      }

      txn.update(userRef, {
        missaoConcluidaEm: hoje,
        ...incrementosXp(MISSAO_XP, dados),
        dataUltimaAtividade: hoje,
        // Primeira ação do dia: descarta o array de metas do dia
        // anterior (mesmo cuidado do check-in em utils/xp.js). Sem
        // isso, fazer a missão antes das metas marcava
        // dataUltimaAtividade=hoje com o array velho e todas as metas
        // de ontem apareciam como já concluídas hoje.
        ...(dados.dataUltimaAtividade !== hoje ? { metasConcluidasHoje: [] } : {}),
      })

      return { sucesso: true, xpGanho: MISSAO_XP }
    })

    if (resultado.sucesso) {
      // Soma o XP da missão no desafio semanal (fire-and-forget).
      registrarAcaoSemanal(uid, { checkins: 0, xp: MISSAO_XP }).catch((err) =>
        console.error('Erro ao registrar missão no desafio semanal:', err)
      )
    }

    return resultado
  } catch (err) {
    console.error('Erro ao concluir missão do dia:', err)
    return { sucesso: false, erro: 'Erro ao salvar a missão. Tente novamente.' }
  } finally {
    emAndamento.delete(chave)
  }
}
