import { db } from '../firebase'
import { collection, query, where, getDocs, limit, orderBy } from 'firebase/firestore'

// Regras do nickname no Gym Wars (as mesmas da geração automática em
// src/utils/rpg.js, que já gera nicknames minúsculos com [a-z0-9_]):
// 3 a 20 caracteres, só letras minúsculas, números e underscore.
// O nickname é sempre salvo normalizado (minúsculo, sem '@' e sem
// espaços), para a busca por prefixo e a busca exata funcionarem.
export const REGEX_NICKNAME_VALIDO = /^[a-z0-9_]{3,20}$/

/**
 * Normaliza um nickname digitado pelo usuário: remove '@', espaços
 * nas pontas e converte para minúsculas.
 * @param {string} nickname
 * @returns {string}
 */
export function normalizarNickname(nickname) {
  if (!nickname || typeof nickname !== 'string') return ''
  return nickname.replace(/@/g, '').trim().toLowerCase()
}

/**
 * Valida um nickname já normalizado.
 * @param {string} nickname
 * @returns {{ valido: boolean, erro: string|null }}
 */
export function validarNickname(nickname) {
  if (!nickname) {
    return { valido: false, erro: 'Digite um nickname.' }
  }
  if (nickname.length < 3) {
    return { valido: false, erro: 'O nickname precisa ter ao menos 3 caracteres.' }
  }
  if (nickname.length > 20) {
    return { valido: false, erro: 'O nickname pode ter no máximo 20 caracteres.' }
  }
  if (!REGEX_NICKNAME_VALIDO.test(nickname)) {
    return { valido: false, erro: 'Use apenas letras, números e underscore (_).' }
  }
  return { valido: true, erro: null }
}

/**
 * Verifica se um nickname está livre no Firestore (coleção users).
 * A comparação ignora maiúsculas/minúsculas porque o nickname é
 * sempre salvo normalizado em minúsculas.
 * @param {string} nickname - já normalizado
 * @param {string} uidAtual - uid do usuário que está trocando (ignorado na checagem)
 * @returns {Promise<boolean>} true se o nickname está livre
 */
export async function verificarNicknameDisponivel(nickname, uidAtual) {
  // orderBy('nickname'): as regras do Firestore só permitem listagem da
  // coleção `users` ao admin ou às consultas limitadas do app, e a de
  // nickname é uma delas (ordenada por nickname, no máximo 25 docs).
  const q = query(
    collection(db, 'users'),
    where('nickname', '==', nickname),
    orderBy('nickname'),
    limit(2)
  )
  const snap = await getDocs(q)
  // Livre se ninguém usa, ou se o único usuário com esse nick é o próprio
  return snap.docs.every((docSnap) => docSnap.id === uidAtual)
}
