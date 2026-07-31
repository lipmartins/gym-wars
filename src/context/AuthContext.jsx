import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import {
  onAuthStateChanged,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth'
import { doc, setDoc, getDoc, onSnapshot, updateDoc, arrayUnion } from 'firebase/firestore'
import { auth, googleProvider, db } from '../firebase'
import { gerarNickname, dataLocalKey } from '../utils/rpg'

const AuthContext = createContext(null)

export function useAuth() {
  return useContext(AuthContext)
}

const DEFAULT_USER = {
  xp: 0,
  forca: 10,
  resistencia: 10,
  disciplina: 10,
  streak: 1,
  bestStreak: 1,
  checkinsTotal: 0,
  treinosTotal: 0,
  metasConcluidasHoje: [],
  historicoDias: {},
  historicoFotos: [],
  treinoMensal: { domingo: ['Dia de Descanso Ativo / Recuperação'] },
  amigos: [],
  grupos: [],
}

function buildNewUser(user, objetivo = 'Saúde') {
  const hojeStr = dataLocalKey()
  const nickname = gerarNickname(user.displayName || 'atleta', user.uid)
  return {
    uid: user.uid,
    nome: user.displayName || 'Atleta RPG',
    email: user.email,
    nickname,
    photoURL: user.photoURL || '',
    objetivo,
    xp: 0,
    forca: 10,
    resistencia: 10,
    disciplina: 10,
    streak: 1,
    bestStreak: 1,
    checkinsTotal: 0,
    treinosTotal: 0,
    metasConcluidasHoje: [],
    dataUltimaAtividade: hojeStr,
    historicoDias: { [hojeStr]: 'metas' },
    historicoFotos: [],
    treinoMensal: { domingo: ['Dia de Descanso Ativo / Recuperação'] },
    amigos: [],
    grupos: [],
  }
}

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null)
  const [usuarioDados, setUsuarioDados] = useState(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setFirebaseUser(user)
        const docRef = doc(db, 'usuarios', user.uid)
        const snap = await getDoc(docRef)
        if (!snap.exists()) {
          await setDoc(docRef, buildNewUser(user))
        }
        onSnapshot(docRef, (s) => {
          if (s.exists()) setUsuarioDados({ ...DEFAULT_USER, ...s.data() })
          setCarregando(false)
        })
      } else {
        setFirebaseUser(null)
        setUsuarioDados(null)
        setCarregando(false)
      }
    })
    return () => unsub()
  }, [])

  const loginGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider)
  }, [])

  const loginEmail = useCallback(async (email, senha) => {
    await signInWithEmailAndPassword(auth, email, senha)
  }, [])

  const cadastrarEmail = useCallback(async (nome, email, senha, objetivo) => {
    const res = await createUserWithEmailAndPassword(auth, email, senha)
    const user = res.user
    await updateProfile(user, { displayName: nome })
    const docRef = doc(db, 'usuarios', user.uid)
    await setDoc(docRef, buildNewUser({ ...user, displayName: nome }, objetivo), { merge: true })
  }, [])

  const logout = useCallback(async () => {
    await signOut(auth)
  }, [])

  const atualizarUsuario = useCallback(async (dados) => {
    if (!firebaseUser) return
    await updateDoc(doc(db, 'usuarios', firebaseUser.uid), dados)
  }, [firebaseUser])

  const addAmigoUid = useCallback(async (amigoUid) => {
    if (!firebaseUser) return
    await updateDoc(doc(db, 'usuarios', firebaseUser.uid), { amigos: arrayUnion(amigoUid) })
  }, [firebaseUser])

  const value = {
    firebaseUser,
    usuarioDados,
    carregando,
    loginGoogle,
    loginEmail,
    cadastrarEmail,
    logout,
    atualizarUsuario,
    addAmigoUid,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
