import React, { createContext, useContext, useEffect, useState } from 'react'
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  signInWithRedirect,
  getRedirectResult,
  sendEmailVerification
} from 'firebase/auth'
import { doc, setDoc, getDoc } from 'firebase/firestore'
import { auth, db, googleProvider } from '../firebase'

const AuthContext = createContext({})

export function useAuth() {
  return useContext(AuthContext)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // Função auxiliar para criar/atualizar o perfil do utilizador no Firestore
  const criarPerfilUsuarioSeNaoExiste = async (userAuth, dadosExtras = {}) => {
    if (!userAuth) return

    const userRef = doc(db, 'users', userAuth.uid)
    const userSnap = await getDoc(userRef)

    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: userAuth.uid,
        nome: userAuth.displayName || dadosExtras.nome || 'Guerreiro RPG',
        email: userAuth.email,
        nivel: 1,
        xp: 0,
        moedas: 0,
        objetivo: dadosExtras.objetivo || 'Emagrecer',
        criadoEm: new Date().toISOString(),
        ...dadosExtras
      })
    }
  }

  // Captura o resultado do login via Google Redirect quando a página recarrega
  useEffect(() => {
    getRedirectResult(auth)
      .then(async (result) => {
        if (result?.user) {
          await criarPerfilUsuarioSeNaoExiste(result.user)
        }
      })
      .catch((error) => {
        console.error("Erro no retorno do redirecionamento do Google:", error)
      })
  }, [])

  // Monitora o estado de autenticação em tempo real
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser)
      setLoading(false)
    })

    return () => unsubscribe()
  }, [])

  // Login com Google usando Redirect (evita bloqueios de pop-up)
  const loginGoogle = async () => {
    return await signInWithRedirect(auth, googleProvider)
  }

  // Login por E-mail e Senha
  const loginEmail = async (email, senha) => {
    return await signInWithEmailAndPassword(auth, email, senha)
  }

  // Cadastro por E-mail e Senha com Envio de Verificação
  const cadastrarEmail = async (nome, email, senha, objetivo) => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, senha)
    const newUser = userCredential.user

    // Envia e-mail de verificação oficial do Firebase
    await sendEmailVerification(newUser)

    // Cria documento no Firestore
    await criarPerfilUsuarioSeNaoExiste(newUser, { nome, objetivo })

    return userCredential
  }

  // Logout
  const logout = async () => {
    return await signOut(auth)
  }

  const value = {
    user,
    loading,
    loginGoogle,
    loginEmail,
    cadastrarEmail,
    logout
  }

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  )
}
