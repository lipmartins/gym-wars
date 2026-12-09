import { collection, doc, getDoc, getDocs, runTransaction } from 'firebase/firestore'
import { db } from '../firebase'
import { todayISO } from '../lib/constants'

// Recordes pessoais por exercício (item 2 da quarta rodada).
//
// Regra: um documento por exercício na subcoleção `users/{uid}/recordes`,
// com id = nome do exercício normalizado. O documento guarda SEMPRE o
// melhor desempenho registrado até agora — tentativas que não superam o
// recorde atual não sobrescrevem nada.
//
// Novo recorde quando a carga for maior que a anterior, ou quando a carga
// for igual e as repetições forem maiores. Não há XP envolvido: o recorde
// é só comemoração, para não inflacionar a competição.
//
// Documento:
//   users/{uid}/recordes/{id-normalizado}
//   { exercicio, categoria, carga, repeticoes, series, data }
//   data: 'YYYY-MM-DD' (dia do registro do recorde)

/**
 * Normaliza o nome do exercício para usar como id do documento:
 * minúsculas, sem acentos, espaços viram hífen.
 * @param {string} nome
 * @returns {string}
 */
export function normalizarNomeExercicio(nome) {
  return String(nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Registra um treino de exercício e detecta se é recorde pessoal.
 * Usa transação para não perder um recorde quando dois dispositivos
 * registram ao mesmo tempo.
 *
 * @param {string} uid
 * @param {{ exercicio: string, categoria?: string, carga: number, series: number, repeticoes: number }} dados
 * @returns {Promise<{ recorde: boolean, anterior: object|null, atual: object }>}
 *   recorde: true quando o registro superou (ou é o primeiro) recorde.
 *   anterior: o recorde anterior, ou null quando é o primeiro registro.
 *   atual: o recorde vigente depois da operação (o novo ou o antigo).
 */
export async function registrarCarga(uid, { exercicio, categoria, carga, series, repeticoes }) {
  if (!uid) throw new Error('Usuário não identificado.')
  const nome = String(exercicio || '').trim()
  if (!nome) throw new Error('Informe o exercício.')

  const cargaNum = Number(carga)
  const seriesNum = Number(series)
  const repeticoesNum = Number(repeticoes)
  if (!Number.isFinite(cargaNum) || cargaNum <= 0) throw new Error('Informe uma carga válida (kg).')
  if (!Number.isFinite(seriesNum) || seriesNum < 1) throw new Error('Informe ao menos 1 série.')
  if (!Number.isFinite(repeticoesNum) || repeticoesNum < 1) throw new Error('Informe ao menos 1 repetição.')

  const id = normalizarNomeExercicio(nome)
  if (!id) throw new Error('Nome de exercício inválido.')
  const ref = doc(db, 'users', uid, 'recordes', id)

  const novo = {
    exercicio: nome,
    categoria: categoria || 'outros',
    carga: cargaNum,
    repeticoes: repeticoesNum,
    series: seriesNum,
    data: todayISO(),
  }

  const resultado = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    const anterior = snap.exists() ? { id: snap.id, ...snap.data() } : null

    const ehRecorde =
      !anterior ||
      cargaNum > Number(anterior.carga) ||
      (cargaNum === Number(anterior.carga) && repeticoesNum > Number(anterior.repeticoes))

    if (ehRecorde) tx.set(ref, novo)
    return { recorde: ehRecorde, anterior, atual: ehRecorde ? { id, ...novo } : anterior }
  })

  return resultado
}

/**
 * Lista todos os recordes do usuário, ordenados por categoria e exercício.
 * @param {string} uid
 * @returns {Promise<Array<{ id: string, exercicio: string, categoria: string, carga: number, repeticoes: number, series: number, data: string }>>}
 */
export async function listarRecordes(uid) {
  if (!uid) return []
  const snap = await getDocs(collection(db, 'users', uid, 'recordes'))
  const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  lista.sort((a, b) => {
    const catA = String(a.categoria || 'outros')
    const catB = String(b.categoria || 'outros')
    if (catA !== catB) return catA < catB ? -1 : 1
    return String(a.exercicio || '').localeCompare(String(b.exercicio || ''), 'pt-BR')
  })
  return lista
}

/**
 * Busca o recorde atual de um exercício específico (ou null).
 * @param {string} uid
 * @param {string} exercicio
 * @returns {Promise<object|null>}
 */
export async function buscarRecorde(uid, exercicio) {
  if (!uid || !exercicio) return null
  const snap = await getDoc(doc(db, 'users', uid, 'recordes', normalizarNomeExercicio(exercicio)))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}

/**
 * Formata uma carga em pt-BR, ex.: 40 ou 42,5.
 * @param {number} carga
 * @returns {string}
 */
export function formatarCarga(carga) {
  return Number(carga).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
}

/**
 * Formata uma data 'YYYY-MM-DD' para 'dd/mm/aaaa'.
 * @param {string} dataISO
 * @returns {string}
 */
export function formatarDataRecorde(dataISO) {
  if (!dataISO || typeof dataISO !== 'string') return ''
  const partes = dataISO.split('-')
  if (partes.length !== 3) return dataISO
  return `${partes[2]}/${partes[1]}/${partes[0]}`
}
