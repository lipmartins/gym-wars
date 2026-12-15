import { METAS, todayISO } from '../lib/constants'
import { semanaId } from './semana'

// Leitura do estado das metas, sem Firestore.
//
// Fica separado de utils/metas.js de propósito: a Home (na abertura
// do app) só precisa saber se a meta já foi concluída para pintar a
// lista — importar daqui evita puxar cumprirMeta (transação, XP,
// desafio semanal) para o bundle inicial. metas.js reexporta estas
// funções para quem já importava de lá.

/**
 * Diz se uma meta já está concluída, lendo só o documento do usuário.
 * Diária: concluída se dataUltimaAtividade é hoje e o id está no array.
 * Semanal (peso): concluída se já registrada nesta semana (segunda-feira).
 * @param {Object} usuarioDados - doc users/{uid} (snapshot do AuthContext)
 * @param {Object} meta - item de METAS
 * @returns {boolean}
 */
export function isMetaConcluida(usuarioDados, meta) {
  if (!usuarioDados || !meta?.id) return false
  // AL-4: resolve a frequência na tabela oficial — a frequência do
  // argumento do chamador não é confiável para decidir o tipo de trava.
  const metaOficial = METAS.find((m) => m.id === meta.id)
  const frequencia = metaOficial ? metaOficial.frequencia : meta.frequencia
  if (frequencia === 'semanal') {
    return usuarioDados.pesoSemanaRegistro === semanaId()
  }
  return (
    usuarioDados.dataUltimaAtividade === todayISO() &&
    Array.isArray(usuarioDados.metasConcluidasHoje) &&
    usuarioDados.metasConcluidasHoje.includes(meta.id)
  )
}

/**
 * Pede o peso em kg num prompt simples (meta semanal de peso).
 * @returns {{ cancelado: boolean, valido?: boolean, pesoKg?: number }}
 */
export function pedirPesoKg() {
  const raw = window.prompt('Qual o seu peso hoje (kg)? Ex.: 82,5', '')
  if (raw === null) return { cancelado: true }
  const peso = Number(String(raw).replace(',', '.').trim())
  if (!Number.isFinite(peso) || peso <= 0 || peso > 500) {
    return { cancelado: false, valido: false }
  }
  return { cancelado: false, valido: true, pesoKg: peso }
}
