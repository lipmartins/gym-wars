import React, { createContext, useContext, useEffect, useState } from 'react'
import { auth, db } from '../firebase'
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth'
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

  // 🚀 Adicionado: Função para logar com o Google
  const loginWithGoogle = async () => {
    const provider = new GoogleAuthProvider()
    return await signInWithPopup(auth, provider)
  }

  // Função para logout (caso precise)
  const logout = async () => {
    return await signOut(auth)
  }

  // Função que atualiza o estado imediatamente na aplicação
  const atualizarUsuario = async (novosDados) => {
    setUsuarioDados((prev) => {
      if (!prev) return novosDados
      return { ...prev, ...novosDados }
    })
  }

  return (
    <AuthContext.Provider value={{ firebaseUser, usuarioDados, loading, atualizarUsuario, loginWithGoogle, logout }}>
      {!loading && children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
