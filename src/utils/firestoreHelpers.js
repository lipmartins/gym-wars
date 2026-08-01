import { db } from '../firebase'
import { collection, query, orderBy, limit, getDocs } from 'firebase/firestore'

// Função para carregar o ranking de usuários
export async function carregarRanking(limite = 10) {
  try {
    const q = query(
      collection(db, 'usuarios'),
      orderBy('xp', 'desc'),
      limit(limite)
    )
    const querySnapshot = await getDocs(q)
    const ranking = []
    querySnapshot.forEach((doc) => {
      ranking.push({ id: doc.id, ...doc.data() })
    })
    return ranking
  } catch (error) {
    console.error('Erro ao carregar ranking:', error)
    return []
  }
}
