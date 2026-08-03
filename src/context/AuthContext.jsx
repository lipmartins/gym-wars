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

import { doc, getDoc, setDoc, collection, query, where, getDocs } from 'firebase/firestore'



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



      // Se a pessoa tentar se convidar a si mesma, cancela

      if (nicknameConvidante === usuarioDados.nickname) {

        localStorage.removeItem('pendente_convite_amigo')

        return

      }



      try {

        // Busca o usuário que enviou o convite pelo nickname

        const q = query(collection(db, 'usuarios'), where('nickname', '==', nicknameConvidante))

        const querySnap = await getDocs(q)



        if (querySnap.empty) {

          localStorage.removeItem('pendente_convite_amigo')

          return

        }



        const docConvidante = querySnap.docs[0]

        const idConvidante = docConvidante.id



        // TODO: Insira aqui a lógica que o seu app usa para criar amizades no Firestore, se houver.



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

          const userRef = doc(db, 'usuarios', user.uid)

          const userSnap = await getDoc(userRef)



          // Função local para pegar a data "AAAA-MM-DD" atual

          const getHojeStr = () => {

            const agora = new Date()

            const ano = agora.getFullYear()

            const mes = String(agora.getMonth() + 1).padStart(2, '0')

            const dia = String(agora.getDate()).padStart(2, '0')

            return `${ano}-${mes}-${dia}`

          }



          // Função para calcular o dia anterior "AAAA-MM-DD"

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



            // Só recalcula o streak se a última atividade registrada não for de hoje

            if (ultimaAtividade !== hojeStr) {

              if (ultimaAtividade === ontemStr) {

                // Entrou ontem e entrou hoje: incrementa a sequência em 1!

                streak += 1

              } else {

                // Passou mais de um dia sem entrar (ou é a primeira vez): reseta a sequência para 1

                streak = 1

              }



              if (streak > bestStreak) {

                bestStreak = streak

              }



              // Atualiza os dados no Firestore com a nova data e o streak corrigido

              const atualizacoes = {

                streak,

                bestStreak,

                dataUltimaAtividade: hojeStr

              }

              

              await setDoc(userRef, atualizacoes, { merge: true })

              dados = { ...dados, ...atualizacoes }

            }



            setUsuarioDados({ id: userSnap.id, ...dados })

          } else {

            const dadosIniciais = {

              nome: user.displayName || 'Atleta',

              email: user.email,

              photoURL: user.photoURL || '',

              xp: 0,

              streak: 1,

              bestStreak: 1,

              dataUltimaAtividade: hojeStr,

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



    // Pega a data de hoje para o novo usuário cadastrado

    const agora = new Date()

    const hojeStr = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`



    const userRef = doc(db, 'usuarios', user.uid)

    const dadosIniciais = {

      nome: nome,

      email: email,

      photoURL: '',

      objetivo: objetivo || 'Emagrecer',

      xp: 0,

      streak: 1,

      bestStreak: 1,

      dataUltimaAtividade: hojeStr,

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
