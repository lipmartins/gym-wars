import React, { createContext, useContext, useEffect, useState } from 'react'
import { auth, db } from '../firebase'
import { 
  onAuthStateChanged, 
  signInWithRedirect, 
  getRedirectResult,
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
    // Captura o resultado quando a página retorna do redirecionamento do Google
    getRedirectResult(auth).catch((error) => {
      console.error('Erro no redirecionamento do Google:', error)
    })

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

  // Função de Login com Google usando Redirecionamento (Ideal para Vercel e celulares)
  const loginGoogle = async () => {
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({
      prompt: 'select_account'
    })
    return await signInWithRedirect(auth, provider)
  }

  // Função de Login com E-mail e Senha
  const loginEmail = async (email, senha) => {
    return await signInWithEmailAndPassword(auth, email, senha)
  }

  // Função de Cadastro com E-mail e Senha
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
