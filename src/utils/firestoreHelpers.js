import { collection, query, orderBy, where, getDocs, limit } from 'firebase/firestore'
import { db } from '../firebase'

export async function carregarRanking() {
  const q = query(collection(db, 'usuarios'), orderBy('xp', 'desc'), limit(50))
  const snap = await getDocs(q)
  const lista = []
  snap.forEach((d) => lista.push({ id: d.id, ...d.data() }))
  return lista
}

export async function buscarUsuarioPorNick(nick) {
  const q = query(collection(db, 'usuarios'), where('nickname', '==', nick))
  const snap = await getDocs(q)
  if (snap.empty) return null
  const docSnap = snap.docs[0]
  return { id: docSnap.id, ...docSnap.data() }
}
