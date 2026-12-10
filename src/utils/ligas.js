import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { currentMonthKey } from '../lib/constants'
import { mesAnteriorKey } from './rankingMensal'

// Ligas mensais (item 5 da quarta rodada).
//
// A liga é calculada a partir do XP ganho NO MÊS CORRENTE, não do XP
// total nem do XP da temporada (que acumula desde a criação do perfil
// e nunca é resetado — ver utils/xp.js).
//
// Fonte do XP mensal: campos `xpMensal` e `mesXp` do documento do
// usuário (users/{uid}). Esses campos são mantidos por incrementosXp
// (src/utils/xp.js): a cada ganho de XP, `xpMensal` soma a quantidade
// e, na virada do mês, é zerado e `mesXp` passa a ser o mês novo.
// Ausência de `xpMensal` é tratada como 0 em todo lugar que lê a liga.
//
// Faixas (XP do mês):
//   Bronze   0–499 XP
//   Prata    500–999 XP
//   Ouro     1000–1999 XP
//   Diamante 2000+ XP
//
// Registro do mês anterior: a liga do mês anterior NÃO é mais gravada
// pelo cliente (M-14, scan 10/12/2026 — antes, qualquer usuário podia
// gravar `ligaMesAnterior: { mes, liga: 'diamante' }` no próprio perfil,
// e a função honesta tinha corrida: se o usuário ganhasse XP antes de
// abrir Perfil/Ranking no mês novo, `xpMensal` já era resetado e a liga
// se perdia). Agora a liga é DERIVADA do documento arquivado em
// `rankings_mensais/{AAAA-MM}` (ver derivarLigaMesAnterior): o XP do
// mês de cada usuário vive no snapshot do mês (AL-7) e a liga é
// calculada dele na leitura. Nenhuma escrita acontece aqui.
//
// Limitação: se o usuário não entrou no top 50 arquivado do mês, não
// há XP do mês dele no snapshot e a liga derivada fica ausente ("—").
// A correção definitiva é arquivar o ranking no servidor com todos os
// usuários (AL-7), não só o top 50.

export const LIGAS = [
  { id: 'bronze', nome: 'Bronze', icone: 'fa-medal', cor: '#CD7F32', min: 0, max: 499 },
  { id: 'prata', nome: 'Prata', icone: 'fa-award', cor: '#C0C0C0', min: 500, max: 999 },
  { id: 'ouro', nome: 'Ouro', icone: 'fa-trophy', cor: '#FFD700', min: 1000, max: 1999 },
  { id: 'diamante', nome: 'Diamante', icone: 'fa-gem', cor: '#4DD8FF', min: 2000, max: null },
]

/**
 * Retorna a liga correspondente ao XP do mês.
 * @param {number} [xpMensal=0] - XP ganho no mês corrente (ausência = 0)
 * @returns {{ id: string, nome: string, icone: string, cor: string, min: number, max: number|null }}
 */
export function ligaDoXpMensal(xpMensal = 0) {
  const xp = Math.max(0, Number(xpMensal) || 0)
  const liga = LIGAS.find((l) => xp >= l.min && (l.max === null || xp <= l.max))
  return liga || LIGAS[0]
}

/**
 * Retorna a liga pelo id salvo (ex.: 'ouro'). Fallback: Bronze.
 * @param {string} id
 * @returns {{ id: string, nome: string, icone: string, cor: string, min: number, max: number|null }}
 */
export function ligaPorId(id) {
  return LIGAS.find((l) => l.id === id) || LIGAS[0]
}

/**
 * Deriva a liga do mês anterior a partir do documento arquivado em
 * `rankings_mensais/{AAAA-MM}` (M-14): lê o snapshot do mês anterior,
 * procura o usuário no top e calcula a liga a partir do XP DO MÊS dele
 * (o snapshot guarda `xp` = xpMensal, ver AL-7 em rankingMensal.js).
 * Só leitura — nunca grava nada no perfil do usuário.
 *
 * @param {string} uid
 * @param {string} [mesAlvo] - chave "AAAA-MM" do mês (padrão: mês anterior)
 * @returns {Promise<{ mes: string, liga: string, xpMensal: number } | null>}
 */
export async function derivarLigaMesAnterior(uid, mesAlvo) {
  if (!uid) return null
  const { chave: mesAnterior } = mesAnteriorKey()
  const mes = mesAlvo || mesAnterior
  if (typeof mes !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return null
  // Nunca derivar o mês corrente nem mês futuro.
  if (mes >= currentMonthKey()) return null
  try {
    const snap = await getDoc(doc(db, 'rankings_mensais', mes))
    if (!snap.exists()) return null
    const top = snap.data().top
    if (!Array.isArray(top)) return null
    const entrada = top.find((e) => e?.uid === uid)
    if (!entrada || !Number.isInteger(entrada.xp) || entrada.xp < 0) return null
    return { mes, liga: ligaDoXpMensal(entrada.xp).id, xpMensal: entrada.xp }
  } catch (err) {
    console.error('Erro ao derivar liga do mês anterior:', err)
    return null
  }
}

/**
 * COMPATIBILIDADE (descontinuada, não grava mais nada): antes, esta
 * função salvava `ligaMesAnterior` no documento do usuário (M-14).
 * Mantida só para os chamadores existentes (PerfilScreen e
 * RankingScreen) não quebrarem: agora ela apenas DERIVA a liga do
 * arquivo mensal e a devolve — sem nenhuma escrita. As telas devem
 * passar a usar derivarLigaMesAnterior() e exibir o resultado direto,
 * em vez de ler `usuarioDados.ligaMesAnterior` (que não é mais
 * preenchido; documentos legados ainda podem tê-lo, e continuam sendo
 * exibidos até a migração das telas).
 *
 * @param {string} uid
 * @param {Object} usuarioDados - documento users/{uid} (não usado mais)
 * @returns {Promise<{ registrado: boolean, mes?: string, liga?: string, motivo?: string }>}
 */
export async function registrarLigaMesAnterior(uid, usuarioDados) {
  if (!uid || !usuarioDados) return { registrado: false, motivo: 'sem-dados' }
  const derivada = await derivarLigaMesAnterior(uid)
  if (!derivada) return { registrado: false, motivo: 'sem-arquivo' }
  return { registrado: false, mes: derivada.mes, liga: derivada.liga, motivo: 'derivado-do-arquivo' }
}
