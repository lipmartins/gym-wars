import React, { createContext, useContext, useEffect, useState } from 'react'
import { auth, db } from '../firebase'
import { onAuthStateChanged } from 'firebase/auth'
import { doc, getDoc, setDoc } from 'firebase/firestore'

const AuthContext = createContext({})

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null)
  const [usuarioDados, setUsuarioDados] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user)
      if (user) {
        try {
          const userRef = doc(db, 'usuarios', user.uid)
          const userSnap = await getDoc(userRef)

          if (userSnap.exists()) {
            setUsuarioDados({ id: userSnap.id, ...userSnap.data() })
          } else {
            // Se o usuário não existir no Firestore por algum motivo, cria um básico
            const dadosIniciais = {
              nome: user.displayName || 'Atleta',
              email: user.email,
              photoURL: user.photoURL || '',
              xp: 0,
              streak: 0,
              bestStreak: 0,
              checkinsTotal: 0,
              treinosTotal: 0,
              nickname: user.email ? user.email.split('@')[0].toLowerCase() : `user_${user.uid.slice(0, 5)}`
            }
            await setDoc(userRef, dadosIniciais)
            setUsuarioDados({ id: user.uid, ...dadosIniciais })
          }
        } catch (error) {
          console.error('Erro ao buscar dados do usuário:', error)
        }
      } else {
        setUsuarioDados(null)
      }
      setLoading(false)
    })

    return () => unsubscribe()
  }, [])

  // Função robusta para atualizar o estado local e forçar a re-renderização
  const atualizarUsuario = async (novosDados) => {
    setUsuarioDados((prev) => {
      if (!prev) return novosDados
      return { ...prev, ...novosDados }
    })
  }

  return (
    <AuthContext.Provider value={{ firebaseUser, usuarioDados, loading, atualizarUsuario }}>
      {!loading && children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
