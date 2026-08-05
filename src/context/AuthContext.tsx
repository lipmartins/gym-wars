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
import { doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore'

const AuthContext = createContext({})

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null)
  const [usuarioDados, setUsuarioDados] = useState(null)
  const [loading, setLoading] = useState(true)

  // 1. Captura o link de convite da URL assim que o app abre
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const amigoConvidou = params.get('convite')
     
    if (amigoConvidou) {
      localStorage.setItem('pendente_convite_amigo', amigoConvidou)
      const novaUrl = window.location.pathname
      window.history.replaceState({}, document.title, novaUrl)
    }
  }, [])

  // 2. Processa o convite automaticamente após o usuário estar logado e com os dados carregados
  useEffect(() => {
    async function processarConvitePendente() {
      if (!usuarioDados || !usuarioDados.nickname || !firebaseUser) return

      const nicknameConvidante = localStorage.getItem('pendente_convite_amigo')
      if (!nicknameConvidante) return

      if (nicknameConvidante === usuarioDados.nickname) {
        localStorage.removeItem('pendente_convite_amigo')
        return
      }

      try {
        let q = query(collection(db, 'usuarios'), where('nickname', '==', nicknameConvidante))
        let querySnap = await getDocs(q)

        if (querySnap.empty) {
          q = query(collection(db, 'users'), where('nickname', '==', nicknameConvidante))
          querySnap = await getDocs(q)
        }

        if (querySnap.empty) {
          localStorage.removeItem('pendente_convite_amigo')
          return
        }

        localStorage.removeItem('pendente_convite_amigo')
      } catch (err) {
        console.error('Erro ao processar convite automático:', err)
      }
    }

    processarConvitePendente()
  }, [usuarioDados, firebaseUser])

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user)
      if (user) {
        try {
          // BUSCA DUPLA: Tenta em 'usuarios', se não achar, tenta em 'users'
          let userRef = doc(db, 'usuarios', user.uid)
          let userSnap = await getDoc(userRef)
          let colecaoAtiva = 'usuarios'

          if (!userSnap.exists()) {
            userRef = doc(db, 'users', user.uid)
            userSnap = await getDoc(userRef)
            if (userSnap.exists()) {
              colecaoAtiva = 'users'
            }
          }

          const getHojeStr = () => {
            const agora = new Date()
            const ano = agora.getFullYear()
            const mes = String(agora.getMonth() + 1).padStart(2, '0')
            const dia = String(agora.getDate()).padStart(2, '0')
            return `${ano}-${mes}-${dia}`
          }

          const getOntemStr = () => {
            const agora = new Date()
            agora.setDate(agora.getDate() - 1)
            const ano = agora.getFullYear()
            const mes = String(agora.getMonth() + 1).padStart(2, '0')
            const dia = String(agora.getDate()).padStart(2, '0')
            return `${ano}-${mes}-${dia}`
          }

          const hojeStr = getHojeStr()
          const ontemStr = getOntemStr()

          if (userSnap.exists()) {
            let dados = userSnap.data()
            let streak = dados.streak || 0
            let bestStreak = dados.bestStreak || 0
            let ultimaAtividade = dados.dataUltimaAtividade
            let metasConcluidasHoje = dados.metasConcluidasHoje || []

            const atualizacoes = {}

            // Se mudou o dia, reseta as metas diárias e atualiza o streak com segurança
            if (ultimaAtividade !== hojeStr) {
              if (ultimaAtividade === ontemStr) {
                streak += 1
              } else {
                streak = 1
              }

              if (streak > bestStreak) {
                bestStreak = streak
              }

              atualizacoes.streak = streak
              atualizacoes.bestStreak = bestStreak
              atualizacoes.dataUltimaAtividade = hojeStr
              atualizacoes.metasConcluidasHoje = [] // Reseta apenas se for um novo dia real
              metasConcluidasHoje = []
            }

            if (Object.keys(atualizacoes).length > 0) {
              await setDoc(userRef, atualizacoes, { merge: true })
              dados = { ...dados, ...atualizacoes }
            }

            setUsuarioDados({ id: userSnap.id, colecao: colecaoAtiva, ...dados })
          } else {
            // Se não existe em nenhuma das duas, cria na padrão 'usuarios'
            const dadosIniciais = {
              nome: user.displayName || 'Atleta',
              email: user.email,
              photoURL: user.photoURL || '',
              foto: user.photoURL || '',
              xp: 0,
              streak: 1,
              bestStreak: 1,
              dataUltimaAtividade: hojeStr,
              metasConcluidasHoje: [],
              checkinsTotal: 0,
              treinosTotal: 0,
              nickname: user.email ? user.email.split('@')[0].toLowerCase() : `user_${user.uid.slice(0, 5)}`
            }
            await setDoc(userRef, dadosIniciais)
            setUsuarioDados({ id: user.uid, colecao: 'usuarios', ...dadosIniciais })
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

  const loginGoogle = async () => {
    const provider = new GoogleAuthProvider()
    return await signInWithPopup(auth, provider)
  }

  const loginEmail = async (email, senha) => {
    return await signInWithEmailAndPassword(auth, email, senha)
  }

  const cadastrarEmail = async (nome, email, senha, objetivo) => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, senha)
    const user = userCredential.user

    await updateProfile(user, { displayName: nome })

    const agora = new Date()
    const hojeStr = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`

    const userRef = doc(db, 'usuarios', user.uid)
    const dadosIniciais = {
      nome: nome,
      email: email,
      photoURL: '',
      foto: '',
      objetivo: objetivo || 'Emagrecer',
      xp: 0,
      streak: 1,
      bestStreak: 1,
      dataUltimaAtividade: hojeStr,
      metasConcluidasHoje: [],
      checkinsTotal: 0,
      treinosTotal: 0,
      nickname: email.split('@')[0].toLowerCase()
    }

    await setDoc(userRef, dadosIniciais)
    setUsuarioDados({ id: user.uid, colecao: 'usuarios', ...dadosIniciais })
    return userCredential
  }

  // AGORA ATUALIZA O ESTADO E PERSISTE DIRETAMENTE NO FIRESTORE AUTOMATICAMENTE!
  const atualizarUsuario = async (novosDados) => {
    if (!firebaseUser) return

    setUsuarioDados((prev) => {
      if (!prev) return novosDados
      return { ...prev, ...novosDados }
    })

    try {
      const colecao = usuarioDados?.colecao || 'usuarios'
      const userRef = doc(db, colecao, firebaseUser.uid)
      await updateDoc(userRef, novosDados)
    } catch (err) {
      console.error('Erro ao salvar atualização no Firestore:', err)
    }
  }

  return (
    <AuthContext.Provider value={{ firebaseUser, usuarioDados, loading, atualizarUsuario, loginGoogle, loginEmail, cadastrarEmail }}>
      {!loading && children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
