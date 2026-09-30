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
 * Busca um usuário no Firestore pelo seu nickname (apelido).
 * @param {string} nickname 
 * @returns {Promise<Object|null>}
 */
export async function buscarUsuarioPorNick(nickname) {
  const nickFormatado = formatarNickname(nickname)
  if (!nickFormatado) return null

  try {
    const q = query(
      collection(db, 'usuarios'),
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
      collection(db, 'usuarios'),
      orderBy('xp', 'desc'),
      limit(limiteQuantidade)
    )

    const querySnapshot = await getDocs(q)
    
    return querySnapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...docSnap.data()
    }))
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
    const userDocRef = doc(db, 'usuarios', uid)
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
      collection(db, 'usuarios'),
      where(documentId(), 'in', idsLimitados)
    )

    const querySnapshot = await getDocs(q)
    return querySnapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...docSnap.data()
    }))
  } catch (error) {
    console.error('Erro ao buscar lista de usuários por IDs:', error)
    return []
  }
}
