import { db } from '../firebase'
import {
  collection,
  query,
  where,
  getDocs,
  getDocsFromCache,
  getDoc,
  getDocFromCache,
  doc,
  limit,
  orderBy
} from 'firebase/firestore'

/**
 * Normaliza uma string de nickname (remove @, espaços e converte para caixa baixa).
 * @param {string} nickname 
 * @returns {string}
 */
export function formatarNickname(nickname) {
  if (!nickname || typeof nickname !== 'string') return ''
  return nickname.replace('@', '').trim().toLowerCase()
}

/**
 * Nome a exibir de um perfil: sempre o nickname — é ele que o usuário pode
 * editar (troca de nickname). O campo `nome` nunca é usado como nome
 * principal: perfis criados sem displayName nasciam com o genérico
 * "Guerreiro RPG", e todo mundo aparecia com o mesmo nome.
 * @param {Object} perfil - doc users/{uid} (ou objeto com nickname/nome)
 * @returns {string}
 */
export function nomeExibicao(perfil) {
  if (!perfil) return 'Atleta'
  return perfil.nickname || perfil.nome || 'Atleta'
}

/**
 * Remove duplicados de uma lista de usuários: primeiro por uid e depois por
 * nickname normalizado (o mesmo atleta pode ter mais de um documento no
 * `users` — p. ex. contas criadas por login com e-mail e com Google — e
 * apareceria várias vezes na busca e no ranking). Quando há mais de um
 * documento com o mesmo nickname, fica o de maior XP.
 * @param {Array<Object>} usuarios
 * @returns {Array<Object>}
 */
export function deduplicarUsuarios(usuarios = []) {
  if (!Array.isArray(usuarios)) return []
  const porUid = new Map()
  for (const u of usuarios) {
    if (!u) continue
    const chave = u.id || u.uid
    if (chave && !porUid.has(chave)) porUid.set(chave, u)
    else if (!chave) porUid.set(`sem-id-${porUid.size}`, u)
  }
  const porNick = new Map()
  for (const u of porUid.values()) {
    const nick = (u.nickname || '').trim().toLowerCase()
    if (!nick) {
      porNick.set(`sem-nick-${porNick.size}`, u)
      continue
    }
    const atual = porNick.get(nick)
    if (!atual || (u.xpTemporada || u.xp || 0) > (atual.xpTemporada || atual.xp || 0)) {
      porNick.set(nick, u)
    }
  }
  return [...porNick.values()]
}

/**
 * Busca um usuário no Firestore pelo seu nickname (apelido).
 * @param {string} nickname 
 * @returns {Promise<Object|null>}
 */
export async function buscarUsuarioPorNick(nickname) {
  const nickFormatado = formatarNickname(nickname)
  if (!nickFormatado) return null

  try {
    // orderBy('nickname'): a consulta por nickname precisa dele — as
    // regras do Firestore só permitem listagem da coleção `users` ao
    // admin ou às consultas limitadas do app, e a de nickname é uma
    // delas (ordenada por nickname, no máximo 25 docs).
    const q = query(
      collection(db, 'users'),
      where('nickname', '==', nickFormatado),
      orderBy('nickname'),
      limit(1)
    )

    const querySnapshot = await getDocs(q)

    if (querySnapshot.empty) {
      return null
    }

    const docSnap = querySnapshot.docs[0]
    return { id: docSnap.id, ...docSnap.data() }
  } catch (error) {
    console.error('Erro ao buscar usuário por nick:', error)
    return null
  }
}

/**
 * Carrega a lista do ranking dos usuários com mais XP.
 * @param {number} limiteQuantidade 
 * @returns {Promise<Array<Object>>}
 */
export async function carregarRanking(limiteQuantidade = 10, aoReceberCache = null) {
  try {
    const q = query(
      collection(db, 'users'),
      orderBy('xp', 'desc'),
      limit(limiteQuantidade)
    )

    // Cache primeiro: getDocs() espera o servidor; o cache persistente
    // do aparelho entrega a lista anterior na hora e o servidor
    // atualiza atrás (callback), sem tela de carregamento.
    if (aoReceberCache) {
      try {
        const doCache = await getDocsFromCache(q)
        if (!doCache.empty) {
          aoReceberCache(deduplicarUsuarios(doCache.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data()
          }))))
        }
      } catch { /* sem cache ainda: segue para o servidor */ }
    }
    const querySnapshot = await getDocs(q)
    return deduplicarUsuarios(querySnapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...docSnap.data()
    })))
  } catch (error) {
    console.error('Erro ao carregar ranking:', error)
    return []
  }
}

/**
 * Busca os dados de um usuário pelo ID (UID).
 * @param {string} uid 
 * @returns {Promise<Object|null>}
 */
export async function buscarUsuarioPorId(uid) {
  if (!uid || typeof uid !== 'string') return null

  try {
    const userDocRef = doc(db, 'users', uid)
    const userSnap = await getDoc(userDocRef)

    if (userSnap.exists()) {
      return { id: userSnap.id, ...userSnap.data() }
    }
    return null
  } catch (error) {
    console.error('Erro ao buscar usuário por ID:', error)
    return null
  }
}

/**
 * Busca múltiplos usuários por uma lista de UIDs em lote (máximo 30 por requisição no Firestore).
 * @param {Array<string>} uidsLista
 * @returns {Promise<Array<Object>>}
 */
export async function buscarUsuariosPorListaIds(uidsLista = [], aoReceberCache = null) {
  if (!Array.isArray(uidsLista) || uidsLista.length === 0) return []

  try {
    // Leitura por getDoc (um documento por vez), NÃO por query `in`:
    // as regras do Firestore só permitem listagem da coleção `users` ao
    // admin ou às consultas limitadas do app — a query por lista de IDs
    // não é uma delas. O get de um único doc continua permitido a
    // qualquer usuário logado (é o que alimenta perfil público, ranking
    // de amigos, membros de clãs e chats).
    const idsLimitados = [...new Set(uidsLista)].slice(0, 30)
    // Cache primeiro (ver carregarRanking): perfis já vistos pintam na
    // hora a partir do aparelho; o servidor confirma/atualiza atrás.
    if (aoReceberCache) {
      try {
        const snapsCache = await Promise.all(
          idsLimitados.map((uid) => getDocFromCache(doc(db, 'users', uid)).catch(() => null))
        )
        const doCache = deduplicarUsuarios(
          snapsCache.filter((s) => s && s.exists()).map((s) => ({ id: s.id, ...s.data() }))
        )
        if (doCache.length > 0) aoReceberCache(doCache)
      } catch { /* sem cache ainda */ }
    }
    const snaps = await Promise.all(
      idsLimitados.map((uid) => getDoc(doc(db, 'users', uid)))
    )
    return deduplicarUsuarios(
      snaps.filter((s) => s.exists()).map((s) => ({ id: s.id, ...s.data() }))
    )
  } catch (error) {
    console.error('Erro ao buscar lista de usuários por IDs:', error)
    return []
  }
}
