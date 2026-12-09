import { db } from '../firebase'
import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  doc,
  limit,
  orderBy,
  documentId
} from 'firebase/firestore'

/**
 * Normaliza uma string de nickname (remove @, espaços e converte para caixa baixa).
 * @param {string} nickname 
 * @returns {string}
 */
export function formatarNickname(nickname) {
  if (!nickname || typeof nickname !== 'string') return ''
  return nickname.replace('@', '').trim().toLowerCase()
}

/**
 * Nome a exibir de um perfil: sempre o nickname — é ele que o usuário pode
 * editar (troca de nickname). O campo `nome` nunca é usado como nome
 * principal: perfis criados sem displayName nasciam com o genérico
 * "Guerreiro RPG", e todo mundo aparecia com o mesmo nome.
 * @param {Object} perfil - doc users/{uid} (ou objeto com nickname/nome)
 * @returns {string}
 */
export function nomeExibicao(perfil) {
  if (!perfil) return 'Atleta'
  return perfil.nickname || perfil.nome || 'Atleta'
}

/**
 * Remove duplicados de uma lista de usuários: primeiro por uid e depois por
 * nickname normalizado (o mesmo atleta pode ter mais de um documento no
 * `users` — p. ex. contas criadas por login com e-mail e com Google — e
 * apareceria várias vezes na busca e no ranking). Quando há mais de um
 * documento com o mesmo nickname, fica o de maior XP.
 * @param {Array<Object>} usuarios
 * @returns {Array<Object>}
 */
export function deduplicarUsuarios(usuarios = []) {
  if (!Array.isArray(usuarios)) return []
  const porUid = new Map()
  for (const u of usuarios) {
    if (!u) continue
    const chave = u.id || u.uid
    if (chave && !porUid.has(chave)) porUid.set(chave, u)
    else if (!chave) porUid.set(`sem-id-${porUid.size}`, u)
  }
  const porNick = new Map()
  for (const u of porUid.values()) {
    const nick = (u.nickname || '').trim().toLowerCase()
    if (!nick) {
      porNick.set(`sem-nick-${porNick.size}`, u)
      continue
    }
    const atual = porNick.get(nick)
    if (!atual || (u.xpTemporada || u.xp || 0) > (atual.xpTemporada || atual.xp || 0)) {
      porNick.set(nick, u)
    }
  }
  return [...porNick.values()]
}

/**
 * Busca um usuário no Firestore pelo seu nickname (apelido).
 * @param {string} nickname 
 * @returns {Promise<Object|null>}
 */
export async function buscarUsuarioPorNick(nickname) {
  const nickFormatado = formatarNickname(nickname)
  if (!nickFormatado) return null

  try {
    const q = query(
      collection(db, 'users'),
      where('nickname', '==', nickFormatado),
      limit(1)
    )

    const querySnapshot = await getDocs(q)

    if (querySnapshot.empty) {
      return null
    }

    const docSnap = querySnapshot.docs[0]
    return { id: docSnap.id, ...docSnap.data() }
  } catch (error) {
    console.error('Erro ao buscar usuário por nick:', error)
    return null
  }
}

/**
 * Carrega a lista do ranking dos usuários com mais XP.
 * @param {number} limiteQuantidade 
 * @returns {Promise<Array<Object>>}
 */
export async function carregarRanking(limiteQuantidade = 10) {
  try {
    const q = query(
      collection(db, 'users'),
      orderBy('xp', 'desc'),
      limit(limiteQuantidade)
    )

    const querySnapshot = await getDocs(q)
    
    // O mesmo atleta pode ter mais de um documento no `users` e apareceria
    // várias vezes no ranking — dedup por uid e por nickname.
    return deduplicarUsuarios(querySnapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...docSnap.data()
    })))
  } catch (error) {
    console.error('Erro ao carregar ranking:', error)
    return []
  }
}

/**
 * Busca os dados de um usuário pelo ID (UID).
 * @param {string} uid 
 * @returns {Promise<Object|null>}
 */
export async function buscarUsuarioPorId(uid) {
  if (!uid || typeof uid !== 'string') return null

  try {
    const userDocRef = doc(db, 'users', uid)
    const userSnap = await getDoc(userDocRef)

    if (userSnap.exists()) {
      return { id: userSnap.id, ...userSnap.data() }
    }
    return null
  } catch (error) {
    console.error('Erro ao buscar usuário por ID:', error)
    return null
  }
}

/**
 * Busca múltiplos usuários por uma lista de UIDs em lote (máximo 30 por requisição no Firestore).
 * @param {Array<string>} uidsLista 
 * @returns {Promise<Array<Object>>}
 */
export async function buscarUsuariosPorListaIds(uidsLista = []) {
  if (!Array.isArray(uidsLista) || uidsLista.length === 0) return []

  try {
    // Firestore limita cláusulas 'in' a no máximo 30 itens
    const idsLimitados = uidsLista.slice(0, 30)
    const q = query(
      collection(db, 'users'),
      where(documentId(), 'in', idsLimitados)
    )

    const querySnapshot = await getDocs(q)
    return deduplicarUsuarios(querySnapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...docSnap.data()
    })))
  } catch (error) {
    console.error('Erro ao buscar lista de usuários por IDs:', error)
    return []
  }
}
