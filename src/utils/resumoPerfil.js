import { db } from '../firebase'
import {
  collection,
  query,
  getDocs,
  getDocsFromCache,
  getDoc,
  getDocFromCache,
  doc,
  setDoc,
  limit,
  orderBy,
} from 'firebase/firestore'
import { deduplicarUsuarios } from './firestoreHelpers'

// Resumo leve de perfil (coleção `resumos/{uid}`): só os campos que
// Home/Ranking exibem. O documento completo em `users/{uid}` carrega
// foto de check-in em base64 (~40 KB), treino, plano alimentar, itens
// comprados etc. — baixar até 50 deles para montar o ranking era o
// maior custo de rede das listas. O resumo fica em ~1–16 KB (a maior
// parte é o avatar) e as listas leem ele; quem ainda não tem resumo
// (conta antiga que não abriu o app depois desta mudança) continua
// aparecendo pelo documento completo, buscado só para os ids que
// faltam. Cada usuário sincroniza o PRÓPRIO resumo ao abrir o app
// (AuthContext) — as regras amaram os valores ao documento real
// (xp do resumo nunca passa do xp do perfil), então o resumo não
// vira atalho para forjar posição no ranking.

const CAMPOS_RESUMO = [
  'nickname',
  'nome',
  'photoURL',
  'xp',
  'xpTemporada',
  'mesTemporada',
  'xpMensal',
  'streak',
  'dataUltimoCheckin',
  'checkinsTotal',
  'itensEquipados',
]

// Avatar em base64 grande não entra no resumo: acima do teto, a lista
// mostra o avatar padrão em vez de baixar dezenas de KB por pessoa.
// (URL https do Storage é curta e sempre entra.)
const TETO_PHOTO_URL = 60000

export function montarResumo(uid, perfil) {
  if (!uid || !perfil) return null
  const resumo = { uid }
  for (const campo of CAMPOS_RESUMO) {
    if (perfil[campo] !== undefined) resumo[campo] = perfil[campo]
  }
  // Mês do xpMensal: no perfil o campo é `mesXp` (utils/xp.js) — antes
  // esta lista procurava `mesMensal` no perfil, campo inexistente, e o
  // resumo nunca carregava o mês. A CHAVE gravada no resumo continua
  // `mesMensal` porque é o nome que as regras atuais de resumos/{uid}
  // aceitam (hasOnly em firestore.rules): gravar `mesXp` seria negado
  // em silêncio e congelaria o resumo inteiro. Quem lê aceita os dois
  // nomes; renomear a chave de verdade exige publicar a regra nova
  // junto com o cliente.
  if (perfil.mesXp !== undefined) resumo.mesMensal = perfil.mesXp
  if (typeof resumo.photoURL === 'string' && resumo.photoURL.length > TETO_PHOTO_URL) {
    delete resumo.photoURL
  }
  return resumo
}

// Último resumo gravado nesta sessão, por uid: o snapshot do perfil
// dispara a cada mudança (moedas, meta, tema...) e sem esta trava
// cada disparo viraria uma escrita. Só grava quando um campo do
// resumo realmente mudou.
const ultimoResumoGravado = new Map()

/**
 * Sincroniza o resumo do próprio usuário (best-effort, nunca lança):
 * se as regras novas ainda não foram publicadas, a escrita é negada
 * em silêncio e o app segue lendo o documento completo.
 */
export async function sincronizarResumo(uid, perfil) {
  const resumo = montarResumo(uid, perfil)
  if (!resumo || !resumo.nickname) return
  const assinatura = JSON.stringify(resumo)
  if (ultimoResumoGravado.get(uid) === assinatura) return
  ultimoResumoGravado.set(uid, assinatura)
  try {
    await setDoc(doc(db, 'resumos', uid), {
      ...resumo,
      atualizadoEm: new Date().toISOString(),
    })
  } catch {
    // Regras ainda não publicadas ou rede: tenta de novo na próxima
    // abertura (a assinatura sai da trava para não bloquear o retry).
    ultimoResumoGravado.delete(uid)
  }
}

function docParaUsuario(snap) {
  return { id: snap.id, ...snap.data() }
}

/**
 * Resumos de uma lista de uids (Home/Ranking de amigos), com o mesmo
 * contrato de buscarUsuariosPorListaIds: cache do aparelho primeiro
 * (callback), servidor atrás. Ids sem resumo caem para o documento
 * completo em `users` — compatibilidade com contas antigas.
 */
export async function buscarResumosPorListaIds(uidsLista = [], aoReceberCache = null) {
  if (!Array.isArray(uidsLista) || uidsLista.length === 0) return []
  const ids = [...new Set(uidsLista)].slice(0, 30)

  if (aoReceberCache) {
    try {
      const snaps = await Promise.all(
        ids.map((uid) => getDocFromCache(doc(db, 'resumos', uid)).catch(() => null))
      )
      const doCache = deduplicarUsuarios(
        snaps.filter((s) => s && s.exists()).map(docParaUsuario)
      )
      if (doCache.length > 0) aoReceberCache(doCache)
    } catch { /* sem cache ainda */ }
  }

  let resumos
  try {
    const snaps = await Promise.all(ids.map((uid) => getDoc(doc(db, 'resumos', uid))))
    resumos = snaps.filter((s) => s.exists()).map(docParaUsuario)
  } catch {
    resumos = []
  }

  const comResumo = new Set(resumos.map((r) => r.id))
  const faltando = ids.filter((uid) => !comResumo.has(uid))
  if (faltando.length === 0) return deduplicarUsuarios(resumos)

  // Compatibilidade: quem não tem resumo ainda aparece pelo perfil
  // completo. Conforme cada um abre o app, o resumo nasce e esta
  // busca some sozinha.
  try {
    const snaps = await Promise.all(faltando.map((uid) => getDoc(doc(db, 'users', uid))))
    const completos = snaps.filter((s) => s.exists()).map(docParaUsuario)
    return deduplicarUsuarios([...resumos, ...completos])
  } catch {
    return deduplicarUsuarios(resumos)
  }
}

/**
 * Ranking geral pelos resumos (orderBy xp desc), cache primeiro.
 * Enquanto houver menos resumos que o limite (migração em andamento),
 * completa com o ranking de `users` em segundo plano para nenhuma
 * conta antiga sumir da lista; com a migração completa, a segunda
 * consulta nem roda.
 */
export async function carregarRankingResumos(limiteQuantidade = 50, aoReceberCache = null) {
  const q = query(collection(db, 'resumos'), orderBy('xp', 'desc'), limit(limiteQuantidade))

  if (aoReceberCache) {
    try {
      const doCache = await getDocsFromCache(q)
      if (!doCache.empty) {
        aoReceberCache(deduplicarUsuarios(doCache.docs.map(docParaUsuario)))
      }
    } catch { /* sem cache ainda */ }
  }

  let resumos
  try {
    const snap = await getDocs(q)
    resumos = snap.docs.map(docParaUsuario)
  } catch {
    resumos = []
  }
  if (resumos.length >= limiteQuantidade) return deduplicarUsuarios(resumos)

  try {
    const qUsers = query(collection(db, 'users'), orderBy('xp', 'desc'), limit(limiteQuantidade))
    const snapUsers = await getDocs(qUsers)
    const completos = snapUsers.docs.map(docParaUsuario)
    const comResumo = new Set(resumos.map((r) => r.id))
    const soCompletos = completos.filter((u) => !comResumo.has(u.id))
    return deduplicarUsuarios([...resumos, ...soCompletos])
      .sort((a, b) => (b.xp || 0) - (a.xp || 0))
      .slice(0, limiteQuantidade)
  } catch {
    return deduplicarUsuarios(resumos)
  }
}
