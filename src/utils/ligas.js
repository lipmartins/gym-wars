import { doc, setDoc } from 'firebase/firestore'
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
// Registro do mês anterior: quando o mês vira, o `xpMensal` do mês que
// terminou é zerado na primeira concessão de XP do mês novo — ou seja,
// a liga do mês anterior se perde se ninguém a salvar antes. Por isso,
// `registrarLigaMesAnterior()` salva, de forma preguiçosa (lazy), a
// liga do mês anterior em `ligaMesAnterior: { mes, liga }` no documento
// do usuário, na primeira leitura de um mês novo (Perfil ou Ranking).
// A escrita é idempotente pelo mês: se `ligaMesAnterior.mes` já for o
// mês anterior, nada é reescrito.
//
// Limitação conhecida: o registro só acontece se o usuário abrir o
// Perfil ou o Ranking ANTES de ganhar o primeiro XP do mês novo. Se
// ele treinar antes de abrir uma dessas telas, `xpMensal`/`mesXp` já
// terão sido resetados e a liga do mês anterior não poderá mais ser
// reconstruída — nesse caso `ligaMesAnterior` fica ausente e a UI
// mostra "mês anterior: —".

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
 * Na primeira leitura de um mês novo, salva a liga do mês anterior em
 * `ligaMesAnterior: { mes, liga }` no documento do usuário (setDoc com
 * merge). Idempotente pelo mês: só escreve se o mês anterior ainda não
 * estiver registrado. Best-effort: qualquer erro é só logado, nunca
 * quebra a tela que chamou.
 *
 * Só registra quando `mesXp` é exatamente o mês anterior ao corrente.
 * Se `mesXp` for o mês atual, ainda não há mês anterior para registrar;
 * se for mais antigo (usuário inativo por 2+ meses), aquele mês não é
 * o mês anterior e a liga dele não é registrada.
 *
 * @param {string} uid
 * @param {Object} usuarioDados - documento users/{uid} (lido via AuthContext)
 * @returns {Promise<{ registrado: boolean, mes?: string, liga?: string, motivo?: string }>}
 */
export async function registrarLigaMesAnterior(uid, usuarioDados) {
  if (!uid || !usuarioDados) return { registrado: false, motivo: 'sem-dados' }

  const mesXp = usuarioDados.mesXp
  if (!mesXp || typeof mesXp !== 'string') return { registrado: false, motivo: 'sem-mes-xp' }

  // Mês atual: o XP mensal ainda é deste mês, não há mês anterior.
  if (mesXp === currentMonthKey()) return { registrado: false, motivo: 'mes-atual' }

  // Só o mês imediatamente anterior conta como "mês anterior".
  const { chave: mesAnterior } = mesAnteriorKey()
  if (mesXp !== mesAnterior) return { registrado: false, motivo: 'mes-antigo' }

  // Idempotência: já registrado para este mês, não reescreve.
  if (usuarioDados.ligaMesAnterior?.mes === mesXp) {
    return { registrado: false, motivo: 'ja-registrado' }
  }

  const liga = ligaDoXpMensal(usuarioDados.xpMensal || 0)

  try {
    await setDoc(
      doc(db, 'users', uid),
      { ligaMesAnterior: { mes: mesXp, liga: liga.id } },
      { merge: true }
    )
    return { registrado: true, mes: mesXp, liga: liga.id }
  } catch (err) {
    console.error('Erro ao registrar liga do mês anterior:', err)
    return { registrado: false, motivo: 'erro' }
  }
}
