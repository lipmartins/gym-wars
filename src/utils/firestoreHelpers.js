import { db } from '../firebase'
import { collection, query, where, getDocs } from 'firebase/firestore'

export async function buscarUsuarioPorNick(nickname) {
  if (!nickname) return null

  // Remove o '@' se a pessoa digitou com arroba e converte para minúsculas
  const nickLimpo = nickname.replace('@', '').trim().toLowerCase()

  const q = query(
    collection(db, 'usuarios'),
    where('nickname', '==', nickLimpo)
  )

  const querySnapshot = await getDocs(q)

  if (querySnapshot.empty) {
    return null
  }

  // Retorna o primeiro usuário encontrado
  const docSnap = querySnapshot.docs[0]
  return { id: docSnap.id, ...docSnap.data() }
}
