import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { db } from '../firebase'
import { NOMES_MESES } from '../lib/constants'
import { nomeExibicao } from './firestoreHelpers'

// Arquivamento do ranking mensal (item 2 da terceira rodada).
//
// Por que arquivar: o XP da temporada (`xpTemporada`) só acumula via
// increment() e `mesTemporada` é preenchido uma única vez, nunca resetado
// (ver utils/xp.js e context/AuthContext.jsx). Ou seja, o XP do mês
// anterior NÃO fica persistido em lugar nenhum — quando o mês vira, o
// ranking final do mês que terminou se perde. A solução é salvar um
// snapshot do top da temporada em `rankings_mensais/{AAAA-MM}`:
//
//   rankings_mensais/{AAAA-MM}
//   {
//     mes: '2026-11',                 // chave do mês arquivado
//     mesLabel: 'Novembro de 2026',   // rótulo pronto para exibir
//     arquivadoEm: Timestamp,         // quando o snapshot foi capturado
//     total: 50,                      // quantos guerreiros entraram no snapshot
//     top: [
//       { uid, nickname, nome, photoURL, xp },  // xp = xpTemporada no momento
//       ...
//     ]
//   }
//
// O arquivamento é PREGUIÇOSO (lazy): na abertura da tela de Ranking,
// `arquivarMesAnteriorSeNecessario()` verifica se já existe o snapshot do
// mês anterior; se não existir, captura o top 50 atual por `xpTemporada` e
// o salva. A escrita é idempotente (transação que só escreve se o doc
// ainda não existir), então vários usuários abrindo a tela ao mesmo tempo
// não criam snapshots duplicados nem sobrescrevem o existente.
//
// Limitação conhecida: como o snapshot é capturado na primeira abertura
// da tela no mês novo (e não à meia-noite da virada), o XP ganho nos
// primeiros dias do mês novo — antes de alguém abrir o Ranking — já entra
// no snapshot do mês anterior. O campo `arquivadoEm` deixa transparente
// quando a captura aconteceu. Também não há como reconstruir meses
// anteriores a este mecanismo: o primeiro snapshot só passa a existir
// depois da primeira virada de mês com o código no ar.
//
// Regras do Firestore: a leitura precisa ser permitida para usuários
// autenticados e a escrita (create) também — ver
// docs/regras-firebase-ranking-mensal.md. Se a escrita for negada, o
// arquivamento falha em silêncio (best-effort) e a tela continua
// funcionando, só exibindo o estado vazio de "mês anterior".

export const LIMITE_SNAPSHOT = 50
export const LIMITE_EXIBICAO = 10

/**
 * Chave "AAAA-MM" do mês anterior à data informada (padrão: hoje).
 * @param {Date} [data]
 * @returns {{ chave: string, ano: number, mes: number }} mes é 1-12
 */
export function mesAnteriorKey(data = new Date()) {
  const ano = data.getMonth() === 0 ? data.getFullYear() - 1 : data.getFullYear()
  const mes = data.getMonth() === 0 ? 12 : data.getMonth() // getMonth() é 0-11; mês anterior em 1-12
  const chave = `${ano}-${String(mes).padStart(2, '0')}`
  return { chave, ano, mes }
}

/**
 * Rótulo em pt-BR de uma chave "AAAA-MM", ex.: "Novembro de 2026".
 * @param {string} chave
 * @returns {string}
 */
export function rotuloMes(chave) {
  if (!chave || typeof chave !== 'string') return ''
  const [ano, mes] = chave.split('-')
  const nomeMes = NOMES_MESES[(Number(mes) || 1) - 1]
  return `${nomeMes} de ${ano}`
}

/**
 * Busca o snapshot mensal mais recente (o mês anterior exibido na tela).
 * Retorna null quando ainda não existe nenhum mês arquivado.
 * @returns {Promise<Object|null>} doc do snapshot ou null
 */
export async function buscarRankingMesAnterior() {
  const q = query(
    collection(db, 'rankings_mensais'),
    orderBy('mes', 'desc'),
    limit(1)
  )
  const snap = await getDocs(q)
  if (snap.empty) return null
  const docSnap = snap.docs[0]
  return { id: docSnap.id, ...docSnap.data() }
}

/**
 * Arquiva o ranking do mês anterior, se ainda não existir snapshot dele.
 * Best-effort: qualquer erro é só logado, nunca quebra a tela.
 * @returns {Promise<{ arquivado: boolean, mes?: string, total?: number, motivo?: string }>}
 */
export async function arquivarMesAnteriorSeNecessario() {
  try {
    const { chave } = mesAnteriorKey()
    const ref = doc(db, 'rankings_mensais', chave)

    const existente = await getDoc(ref)
    if (existente.exists()) {
      return { arquivado: false, motivo: 'ja-existe' }
    }

    // Top da temporada no momento da captura, ordenado por xpTemporada.
    const q = query(
      collection(db, 'users'),
      orderBy('xpTemporada', 'desc'),
      limit(LIMITE_SNAPSHOT)
    )
    const snap = await getDocs(q)
    const top = snap.docs
      .map((docSnap) => {
        const d = docSnap.data()
        return {
          uid: docSnap.id,
          nickname: d.nickname || 'atleta',
          nome: nomeExibicao(d),
          photoURL: d.photoURL || null,
          xp: d.xpTemporada || 0,
        }
      })
      .filter((u) => u.xp > 0)

    // Ninguém com XP na temporada: não há o que arquivar (tentar de novo
    // numa próxima abertura, quando já houver XP acumulado).
    if (top.length === 0) {
      return { arquivado: false, motivo: 'sem-xp' }
    }

    // Transação: só escreve se o doc continuar inexistente (protege
    // contra dois clientes arquivando ao mesmo tempo).
    await runTransaction(db, async (txn) => {
      const atual = await txn.get(ref)
      if (atual.exists()) return
      txn.set(ref, {
        mes: chave,
        mesLabel: rotuloMes(chave),
        arquivadoEm: serverTimestamp(),
        total: top.length,
        top,
      })
    })

    return { arquivado: true, mes: chave, total: top.length }
  } catch (err) {
    console.error('Erro ao arquivar ranking do mês anterior:', err)
    return { arquivado: false, motivo: 'erro' }
  }
}
