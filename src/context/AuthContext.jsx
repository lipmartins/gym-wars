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
import { doc, setDoc, getDoc, updateDoc, onSnapshot } from 'firebase/firestore'
import { auth, db, googleProvider } from '../firebase'
import { gerarNickname, currentMonthKey } from '../lib/constants'
import { concederXp, executarCheckinDiario } from '../utils/xp'

const AuthContext = createContext({})

export function useAuth() {
  return useContext(AuthContext)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [usuarioDados, setUsuarioDados] = useState(null)
  const [loading, setLoading] = useState(true)

  // Função auxiliar para criar o perfil inicial no Firestore se não existir.
  // NUNCA sobrescreve um documento existente: se o doc já existe, só
  // preenche (com merge) os campos que faltam — p.ex. contas criadas antes
  // de xpTemporada/mesTemporada existirem. O setDoc sem merge com xp: 0
  // só acontece na criação, nunca sobre um perfil com XP acumulado.
  const criarPerfilUsuarioSeNaoExiste = async (userAuth, dadosExtras = {}) => {
    if (!userAuth) return

    const userRef = doc(db, 'users', userAuth.uid)
    const userSnap = await getDoc(userRef)

    if (!userSnap.exists()) {
      const novoPerfil = {
        uid: userAuth.uid,
        nome: userAuth.displayName || dadosExtras.nome || 'Guerreiro RPG',
        nickname: gerarNickname(userAuth.displayName || dadosExtras.nome || 'guerreiro', userAuth.uid),
        email: userAuth.email,
        nivel: 1,
        xp: 0,
        xpTemporada: 0,
        mesTemporada: currentMonthKey(),
        moedas: 0,
        objetivo: dadosExtras.objetivo || 'Emagrecer',
        dataUltimoCheckin: '',
        checkinsTotal: 0,
        streak: 0,
        criadoEm: new Date().toISOString(),
        ...dadosExtras
      }
      await setDoc(userRef, novoPerfil)
      return
    }

    // Documento existente: preencher apenas os campos que faltam.
    const dados = userSnap.data() || {}
    const faltando = {}
    const padroes = {
      nivel: 1,
      xp: 0,
      xpTemporada: 0,
      mesTemporada: currentMonthKey(),
      moedas: 0,
      checkinsTotal: 0,
      streak: 0,
      dataUltimoCheckin: '',
    }
    for (const [campo, valor] of Object.entries(padroes)) {
      if (dados[campo] === undefined) faltando[campo] = valor
    }
    if (Object.keys(faltando).length > 0) {
      await setDoc(userRef, faltando, { merge: true })
    }
  }

  // Captura o retorno do redirecionamento do Google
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

  // Escuta autenticação e sincroniza em tempo real com o Firestore
  useEffect(() => {
    let unsubscribeFirestore = null

    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser)

      if (currentUser) {
        const userRef = doc(db, 'users', currentUser.uid)
        
        // Garante que o documento existe antes de escutar
        await criarPerfilUsuarioSeNaoExiste(currentUser)

        // Escuta atualizações do Firestore em tempo real (XP, Nível, Checkin)
        unsubscribeFirestore = onSnapshot(
          userRef,
          (docSnap) => {
            if (docSnap.exists()) {
              setUsuarioDados(docSnap.data())
            }
          },
          (error) => {
            console.error('Erro ao escutar o perfil do usuário:', error)
          }
        )
      } else {
        setUsuarioDados(null)
        if (unsubscribeFirestore) unsubscribeFirestore()
      }

      setLoading(false)
    })

    return () => {
      unsubscribeAuth()
      if (unsubscribeFirestore) unsubscribeFirestore()
    }
  }, [])

  // Adiciona XP ao perfil — delega para concederXp (utils/xp.js), que soma
  // com increment() em xp E xpTemporada e mantém mesTemporada.
  const adicionarXp = async (quantidade) => {
    if (!user) return { sucesso: false, erro: 'Usuário não autenticado' }
    return await concederXp(user.uid, quantidade)
  }

  // Atualiza campos do perfil (usado pela TreinoScreen para salvar treino/dieta)
  const atualizarUsuario = async (dados) => {
    if (!user) return { sucesso: false, erro: 'Usuário não autenticado' }
    try {
      const userRef = doc(db, 'users', user.uid)
      await updateDoc(userRef, dados)
      return { sucesso: true }
    } catch (err) {
      console.error('Erro ao atualizar perfil:', err)
      return { sucesso: false, erro: 'Erro ao salvar. Tente novamente.' }
    }
  }

  // Realiza Check-in Diário com foto e blindagem de 1x ao dia.
  // Delega para executarCheckinDiario (utils/xp.js), que trava com
  // transação do Firestore: aborta se já houver check-in hoje.
  const realizarCheckinDiario = async (urlFoto) => {
    if (!user) return { sucesso: false, erro: 'Usuário não autenticado' }

    const res = await executarCheckinDiario(user.uid, urlFoto)
    if (res.jaFeitoHoje) {
      return { sucesso: false, erro: 'Você já realizou o check-in hoje! Apenas 1 por dia.' }
    }
    return res
  }

  // Login com Google via Redirect
  const loginGoogle = async () => {
    return await signInWithRedirect(auth, googleProvider)
  }

  // Login por E-mail e Senha
  const loginEmail = async (email, senha) => {
    return await signInWithEmailAndPassword(auth, email, senha)
  }

  // Cadastro com envio de verificação por e-mail
  const cadastrarEmail = async (nome, email, senha, objetivo) => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, senha)
    const newUser = userCredential.user

    await sendEmailVerification(newUser)
    await criarPerfilUsuarioSeNaoExiste(newUser, { nome, objetivo })

    return userCredential
  }

  // Logout
  const logout = async () => {
    return await signOut(auth)
  }

  const value = {
    user,
    usuarioDados,
    loading,
    loginGoogle,
    loginEmail,
    cadastrarEmail,
    realizarCheckinDiario,
    adicionarXp,
    atualizarUsuario,
    logout
  }

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  )
}
