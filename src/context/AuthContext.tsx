import React, { createContext, useContext, useEffect, useState } from 'react'
import { auth, db } from '../firebase'
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  updateProfile 
} from 'firebase/auth'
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

  // 1. Login com Google (nome exato esperado pelo AuthScreen)
  const loginGoogle = async () => {
    const provider = new GoogleAuthProvider()
    return await signInWithPopup(auth, provider)
  }

  // 2. Login com E-mail e Senha
  const loginEmail = async (email, senha) => {
    return await signInWithEmailAndPassword(auth, email, senha)
  }

  // 3. Cadastro com E-mail, Senha e Objetivo
  const cadastrarEmail = async (nome, email, senha, objetivo) => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, senha)
    const user = userCredential.user

    await updateProfile(user, { displayName: nome })

    const userRef = doc(db, 'usuarios', user.uid)
    const dadosIniciais = {
      nome: nome,
      email: email,
      photoURL: '',
      objetivo: objetivo || 'Emagrecer',
      xp: 0,
      streak: 0,
      bestStreak: 0,
      checkinsTotal: 0,
      treinosTotal: 0,
      nickname: email.split('@')[0].toLowerCase()
    }

    await setDoc(userRef, dadosIniciais)
    setUsuarioDados({ id: user.uid, ...dadosIniciais })
    return userCredential
  }

  const atualizarUsuario = async (novosDados) => {
    setUsuarioDados((prev) => {
      if (!prev) return novosDados
      return { ...prev, ...novosDados }
    })
  }

  return (
    <AuthContext.Provider value={{ firebaseUser, usuarioDados, loading, atualizarUsuario, loginGoogle, loginEmail, cadastrarEmail }}>
      {!loading && children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
