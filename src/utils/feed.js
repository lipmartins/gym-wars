import { db } from '../firebase'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore'

// Feed dos amigos (Função 1).
//
// Modelo: coleção `feed_acoes`, um documento por ação num check-in:
//   {
//     alvoUid: string,   // dono do check-in curtido/comentado
//     data: string,      // data ISO 'AAAA-MM-DD' do check-in
//     deUid: string,     // quem curtiu/comentou
//     tipo: 'curtida' | 'comentario',
//     texto?: string,    // só no comentário (1..200 caracteres)
//     criadoEm: string,  // ISO
//   }
//
// Curtida tem id determinístico `${alvoUid}_${data}_${deUid}` — uma por
// usuário por check-in; tocar de novo apaga o documento (descurtir).
// Comentário tem id automático (addDoc). Só amigos interagem: o feed só
// mostra check-ins de amigos, e as regras conferem a amizade na criação.

export function idCurtida(alvoUid, data, deUid) {
  return `${alvoUid}_${data}_${deUid}`
}

/**
 * Busca curtidas e comentários de um check-in (alvo + data).
 * Uma só consulta (limit 50, teto das regras) cobre os dois tipos.
 * @param {string} alvoUid
 * @param {string} data - 'AAAA-MM-DD'
 * @returns {Promise<{ curtidas: Array, comentarios: Array }>}
 */
export async function buscarAcoesCheckin(alvoUid, data) {
  if (!alvoUid || !data) return { curtidas: [], comentarios: [] }
  try {
    const q = query(
      collection(db, 'feed_acoes'),
      where('alvoUid', '==', alvoUid),
      where('data', '==', data),
      limit(50)
    )
    const snap = await getDocs(q)
    const curtidas = []
    const comentarios = []
    snap.forEach((d) => {
      const acao = { id: d.id, ...d.data() }
      if (acao.tipo === 'curtida') curtidas.push(acao)
      else if (acao.tipo === 'comentario') comentarios.push(acao)
    })
    comentarios.sort((a, b) => String(a.criadoEm || '').localeCompare(String(b.criadoEm || '')))
    return { curtidas, comentarios }
  } catch (err) {
    console.error('Erro ao buscar ações do feed:', err)
    return { curtidas: [], comentarios: [] }
  }
}

/**
 * Curte um check-in (cria o doc de curtida com id determinístico).
 * @returns {Promise<{ sucesso: boolean, erro?: string }>}
 */
export async function curtirCheckin({ alvoUid, data, deUid }) {
  if (!alvoUid || !data || !deUid) return { sucesso: false, erro: 'Dados inválidos.' }
  if (alvoUid === deUid) return { sucesso: false, erro: 'Você não pode curtir o próprio check-in.' }
  try {
    await setDoc(doc(db, 'feed_acoes', idCurtida(alvoUid, data, deUid)), {
      alvoUid,
      data,
      deUid,
      tipo: 'curtida',
      criadoEm: new Date().toISOString(),
    })
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao curtir check-in:', err)
    return { sucesso: false, erro: 'Não foi possível curtir. Tente novamente.' }
  }
}

/**
 * Descurte um check-in (apaga o doc de curtida). Só o dono apaga
 * (as regras só permitem delete pelo deUid).
 */
export async function descurtirCheckin({ alvoUid, data, deUid }) {
  if (!alvoUid || !data || !deUid) return { sucesso: false, erro: 'Dados inválidos.' }
  try {
    await deleteDoc(doc(db, 'feed_acoes', idCurtida(alvoUid, data, deUid)))
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao descurtir check-in:', err)
    return { sucesso: false, erro: 'Não foi possível descurtir. Tente novamente.' }
  }
}

/**
 * Comenta num check-in (id automático).
 * @returns {Promise<{ sucesso: boolean, erro?: string }>}
 */
export async function comentarCheckin({ alvoUid, data, deUid, texto }) {
  const textoLimpo = (texto || '').trim()
  if (!alvoUid || !data || !deUid) return { sucesso: false, erro: 'Dados inválidos.' }
  if (alvoUid === deUid) return { sucesso: false, erro: 'Você não pode comentar o próprio check-in.' }
  if (textoLimpo.length < 1 || textoLimpo.length > 200) {
    return { sucesso: false, erro: 'O comentário precisa ter de 1 a 200 caracteres.' }
  }
  try {
    await addDoc(collection(db, 'feed_acoes'), {
      alvoUid,
      data,
      deUid,
      tipo: 'comentario',
      texto: textoLimpo,
      criadoEm: new Date().toISOString(),
    })
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao comentar check-in:', err)
    return { sucesso: false, erro: 'Não foi possível comentar. Tente novamente.' }
  }
}

// "hoje", "ontem" ou "há X dias" a partir de uma data ISO 'AAAA-MM-DD'.
// Comparação por dias do calendário (meia-noite local), não por 24 h.
export function tempoDesdeCheckin(dataISO) {
  if (!dataISO || typeof dataISO !== 'string') return ''
  const [ano, mes, dia] = dataISO.split('-').map(Number)
  if (!ano || !mes || !dia) return ''
  const data = new Date(ano, mes - 1, dia)
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const diffDias = Math.round((hoje - data) / 86400000)
  if (diffDias <= 0) return 'hoje'
  if (diffDias === 1) return 'ontem'
  return `há ${diffDias} dias`
}
