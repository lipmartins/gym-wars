import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
} from 'firebase/firestore'
import { db } from '../firebase'
import { NOMES_MESES, currentMonthKey } from '../lib/constants'
import { nomeExibicao } from './firestoreHelpers'

// Arquivamento do ranking mensal (item 2 da terceira rodada).
//
// Por que arquivar: o XP da temporada (`xpTemporada`) só acumula via
// increment() e `mesTemporada` é preenchido uma única vez, nunca resetado
// (ver utils/xp.js e context/AuthContext.jsx). Ou seja, o XP do mês
// anterior NÃO fica persistido em lugar nenhum — quando o mês vira, o
// ranking final do mês que terminou se perde. A solução é salvar um
// snapshot do top do mês em `rankings_mensais/{AAAA-MM}`:
//
//   rankings_mensais/{AAAA-MM}
//   {
//     mes: '2026-11',                 // chave do mês arquivado
//     mesLabel: 'Novembro de 2026',   // rótulo pronto para exibir
//     arquivadoEm: Timestamp,         // quando o snapshot foi capturado
//     total: 50,                      // quantos guerreiros entraram no snapshot
//     top: [
//       { uid, nickname, nome, photoURL, xp },  // xp = XP DO MÊS
//       ...
//     ]
//   }
//
// AL-7 (scan 10/12/2026): o snapshot usava `xpTemporada` (acumulado da
// temporada, nunca resetado) — agora usa o XP DO MÊS (`xpMensal` com
// `mesXp` igual ao mês arquivado). Antes do arquivamento, o conteúdo é
// VALIDADO (validarSnapshotMensal): top ordenado por XP desc, no máximo
// 50 entradas, cada entrada com uid/nickname/xp válidos, e o mês
// arquivado nunca pode ser o mês corrente nem um mês futuro. A escrita
// continua sendo do cliente (lazy, na abertura do Ranking) — a correção
// definitiva é o arquivamento por Cloud Function agendada no fim do mês;
// por escrita direta no console o snapshot continua falsificável, e a
// trava definitiva precisa estar nas regras (o grupo de regras valida
// formato de `mes`, ordenação e tamanho do top).
//
// Limitação conhecida: como o snapshot é capturado na primeira abertura
// da tela no mês novo (e não à meia-noite da virada), o XP ganho nos
// primeiros dias do mês novo — antes de alguém abrir o Ranking — já
// resetou o `xpMensal` de quem treinou, e esse XP não entra no snapshot
// do mês anterior. O campo `arquivadoEm` deixa transparente quando a
// captura aconteceu. Também não há como reconstruir meses anteriores a
// este mecanismo: o primeiro snapshot só passa a existir depois da
// primeira virada de mês com o código no ar.
//
// Regras do Firestore: a leitura precisa ser permitida para usuários
// autenticados e a escrita (create) também — ver
// docs/regras-firebase-ranking-mensal.md. Se a escrita/consulta for
// negada, o arquivamento devolve motivo 'erro' e a tela avisa de
// forma discreta (toast) em vez de falhar em silêncio.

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
 * Chave "AAAA-MM" do mês de uma data (currentMonthKey() não aceita
 * argumento — esta versão local existe para validar com data de teste).
 * @param {Date} data
 * @returns {string}
 */
function chaveMes(data) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`
}

/**
 * Valida o conteúdo de um snapshot mensal ANTES de gravar (AL-7).
 * Pura (sem Firestore) para poder ser testada localmente.
 * @param {{ mes: string, top: Array<{ uid: string, nickname: string, xp: number }> }} snapshot
 * @param {Date} [agora=new Date()] - data de referência (para testes)
 * @returns {{ valido: boolean, motivo?: string }}
 */
export function validarSnapshotMensal(snapshot, agora = new Date()) {
  if (!snapshot || typeof snapshot !== 'object') return { valido: false, motivo: 'snapshot-invalido' }
  const { mes, top } = snapshot
  // Mês no formato AAAA-MM e sempre PASSADO: nunca o mês corrente nem
  // um mês futuro (antes, dava até para arquivar '9999-99').
  if (typeof mes !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
    return { valido: false, motivo: 'mes-invalido' }
  }
  if (mes >= chaveMes(agora)) {
    return { valido: false, motivo: 'mes-nao-passado' }
  }
  if (!Array.isArray(top) || top.length === 0 || top.length > LIMITE_SNAPSHOT) {
    return { valido: false, motivo: 'top-invalido' }
  }
  let xpAnterior = Infinity
  const uids = new Set()
  for (const entrada of top) {
    if (!entrada || typeof entrada !== 'object') return { valido: false, motivo: 'entrada-invalida' }
    // uid e nickname válidos; xp inteiro >= 0.
    if (typeof entrada.uid !== 'string' || entrada.uid.trim() === '') {
      return { valido: false, motivo: 'uid-invalido' }
    }
    if (uids.has(entrada.uid)) return { valido: false, motivo: 'uid-duplicado' }
    uids.add(entrada.uid)
    if (typeof entrada.nickname !== 'string' || entrada.nickname.trim() === '' || entrada.nickname.length > 20) {
      return { valido: false, motivo: 'nickname-invalido' }
    }
    if (!Number.isInteger(entrada.xp) || entrada.xp < 0) {
      return { valido: false, motivo: 'xp-invalido' }
    }
    // Top ordenado por XP desc (sem inversões).
    if (entrada.xp > xpAnterior) return { valido: false, motivo: 'top-desordenado' }
    xpAnterior = entrada.xp
    // photoURL, quando presente, precisa ser string (nunca URL arbitrária
    // longa demais — o limite de tamanho fica nas regras).
    if (entrada.photoURL !== null && entrada.photoURL !== undefined && typeof entrada.photoURL !== 'string') {
      return { valido: false, motivo: 'foto-invalida' }
    }
  }
  return { valido: true }
}

/**
 * Busca o snapshot mensal mais recente (o mês anterior exibido na tela).
 * Retorna null quando ainda não existe nenhum mês arquivado.
 * AL-7: ignora documentos de mês futuro ou do mês corrente (antes, um
 * doc forjado '9999-99' seria exibido como "mês anterior" por ser o
 * maior em orderBy('mes','desc')).
 * @returns {Promise<Object|null>} doc do snapshot ou null
 */
export async function buscarRankingMesAnterior() {
  const mesCorrenteBusca = currentMonthKey()
  // Caminho direto: o doc do mês anterior (id = AAAA-MM) é o exibido
  // no caso normal — 1 leitura em vez de baixar até 5 snapshots (cada
  // um com top 50 e fotos base64). Cache do aparelho primeiro.
  const { chave } = mesAnteriorKey()
  const refDireta = doc(db, 'rankings_mensais', chave)
  for (const buscar of [getDocFromCache, getDoc]) {
    try {
      const direto = await buscar(refDireta)
      if (direto.exists()) {
        const dados = direto.data()
        if (dados.mes === chave && dados.mes < mesCorrenteBusca && Array.isArray(dados.top)) {
          return { id: direto.id, ...dados }
        }
        break
      }
    } catch { /* sem cache ou negado: tenta a consulta abaixo */ }
  }
  const q = query(
    collection(db, 'rankings_mensais'),
    orderBy('mes', 'desc'),
    limit(5)
  )
  let snap
  try {
    snap = await getDocsFromCache(q)
    if (snap.empty) snap = await getDocs(q)
  } catch {
    snap = await getDocs(q)
  }
  if (snap.empty) return null
  const mesCorrente = currentMonthKey()
  for (const docSnap of snap.docs) {
    const dados = docSnap.data()
    if (
      typeof dados.mes === 'string' &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(dados.mes) &&
      dados.mes < mesCorrente &&
      Array.isArray(dados.top)
    ) {
      return { id: docSnap.id, ...dados }
    }
  }
  return null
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

    // AL-7: o top usa o XP DO MÊS (`xpMensal`), não o `xpTemporada`
    // acumulado. Só entram usuários cujo `mesXp` ainda é o mês
    // arquivado — quem já ganhou XP no mês novo teve o `xpMensal`
    // resetado e o XP do mês anterior dele se perdeu (limitação
    // conhecida, documentada no cabeçalho deste arquivo).
    // Pagina por xpMensal desc (consulta que as regras liberam:
    // orderBy xpMensal + limit 50) filtrando mesXp no cliente, até
    // juntar o top do mês arquivado ou esgotar as páginas — assim
    // quem já ganhou XP no mês novo não empurra os atletas do mês
    // arquivado para fora do snapshot (truncar na 1ª página era o
    // bug), sem precisar de where sem limite (negado pelas regras)
    // nem de índice composto.
    const candidatos = []
    let ultimoDoc = null
    for (let pagina = 0; pagina < 20 && candidatos.length < LIMITE_SNAPSHOT; pagina += 1) {
      const restricoes = [orderBy('xpMensal', 'desc'), limit(50)]
      if (ultimoDoc) restricoes.push(startAfter(ultimoDoc))
      const snap = await getDocs(query(collection(db, 'users'), ...restricoes))
      if (snap.empty) break
      ultimoDoc = snap.docs[snap.docs.length - 1]
      for (const docSnap of snap.docs) {
        const d = docSnap.data()
        if (d.mesXp === chave && (d.xpMensal || 0) > 0) {
          candidatos.push({
            uid: docSnap.id,
            nickname: d.nickname || 'atleta',
            nome: nomeExibicao(d),
            photoURL: d.photoURL || null,
            xp: d.xpMensal || 0,
          })
        }
      }
      if (snap.docs.length < 50) break
    }
    const top = candidatos
      .sort((a, b) => b.xp - a.xp)
      .slice(0, LIMITE_SNAPSHOT)

    // Ninguém com XP no mês: não há o que arquivar (tentar de novo
    // numa próxima abertura, quando já houver XP acumulado).
    if (top.length === 0) {
      return { arquivado: false, motivo: 'sem-xp' }
    }

    // AL-7: valida o conteúdo ANTES de gravar — top ordenado por XP
    // desc, no máximo 50, entradas com uid/nickname/xp válidos, mês
    // passado (nunca corrente nem futuro).
    const snapshot = {
      mes: chave,
      mesLabel: rotuloMes(chave),
      total: top.length,
      top,
    }
    const validacao = validarSnapshotMensal(snapshot)
    if (!validacao.valido) {
      console.error('Snapshot mensal inválido, arquivamento cancelado:', validacao.motivo)
      return { arquivado: false, motivo: validacao.motivo }
    }

    // Transação: só escreve se o doc continuar inexistente (protege
    // contra dois clientes arquivando ao mesmo tempo).
    await runTransaction(db, async (txn) => {
      const atual = await txn.get(ref)
      if (atual.exists()) return
      txn.set(ref, {
        ...snapshot,
        arquivadoEm: serverTimestamp(),
      })
    })

    return { arquivado: true, mes: chave, total: top.length }
  } catch (err) {
    console.error('Erro ao arquivar ranking do mês anterior:', err)
    return { arquivado: false, motivo: 'erro' }
  }
}
