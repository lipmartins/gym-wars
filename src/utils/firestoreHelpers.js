import { db } from '../firebase'
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  getDoc,
  doc, 
  limit, 
  orderBy 
} from 'firebase/firestore'

/**
 * Busca um usuário no Firestore pelo seu nickname (apelido)
 */
export async function buscarUsuarioPorNick(nickname) {
  if (!nickname) return null

  try {
    const nickFormatado = nickname.replace('@', '').trim().toLowerCase()
    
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
 * Carrega a lista do ranking dos usuários com mais XP
 */
export async function carregarRanking(limite = 10) {
  try {
    const q = query(
      collection(db, 'usuarios'),
      orderBy('xp', 'desc'),
      limit(limite)
    )
    
    const querySnapshot = await getDocs(q)
    const ranking = []
    
    querySnapshot.forEach((docSnap) => {
      ranking.push({ id: docSnap.id, ...docSnap.data() })
    })
    
    return ranking
  } catch (error) {
    console.error('Erro ao carregar ranking:', error)
    return []
  }
}

/**
 * Busca os dados de um usuário pelo ID (UID)
 */
export async function buscarUsuarioPorId(uid) {
  if (!uid) return null
  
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
