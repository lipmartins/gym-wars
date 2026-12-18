import { db } from '../firebase'
import { agoraSaoPaulo, diaSemanaDeData } from './lembreteCheckin'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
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
 * Escuta curtidas/comentários de um check-in em tempo real
 * (comentário instantâneo, 17 dez 2026): quem está com o feed
 * aberto vê comentário/curtida nova sem sair e voltar.
 * Retorna a função para cancelar a escuta.
 */
export function ouvirAcoesCheckin(alvoUid, data, aoAtualizar) {
  if (!alvoUid || !data) return () => {}
  const q = query(
    collection(db, 'feed_acoes'),
    where('alvoUid', '==', alvoUid),
    where('data', '==', data),
    limit(50)
  )
  return onSnapshot(q, (snap) => {
    const curtidas = []
    const comentarios = []
    snap.forEach((d) => {
      const acao = { id: d.id, ...d.data() }
      if (acao.tipo === 'curtida') curtidas.push(acao)
      else if (acao.tipo === 'comentario') comentarios.push(acao)
    })
    comentarios.sort((a, b) => String(a.criadoEm || '').localeCompare(String(b.criadoEm || '')))
    aoAtualizar({ curtidas, comentarios })
  }, (err) => {
    console.error('Erro ao escutar ações do feed:', err)
  })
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
    const criadoEm = new Date().toISOString()
    const ref = await addDoc(collection(db, 'feed_acoes'), {
      alvoUid,
      data,
      deUid,
      tipo: 'comentario',
      texto: textoLimpo,
      criadoEm,
    })
    return { sucesso: true, id: ref.id, criadoEm }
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

// ---------------------------------------------------------------------------
// Feed semanal (14 dez 2026): cada check-in vira uma postagem própria em
// `feed_posts`, acumulando de segunda a domingo. Domingo à meia-noite a
// semana vira e o feed nasce limpo pelo filtro de `semanaId` — sem job de
// limpeza; postagens antigas ficam no banco, só fora do feed.
//
// Id determinístico `${autorUid}_${data}`: um check-in por dia, então uma
// postagem por dia — e a chave é a MESMA de `feed_acoes` (alvoUid+data),
// então curtidas/comentários existentes continuam valendo sem migração.
// ---------------------------------------------------------------------------

// Segunda-feira (AAAA-MM-DD) da semana de uma data ISO, em aritmética
// UTC — a data já é o dia do calendário em São Paulo, então nada de
// fuso do aparelho deslocando a virada.
export function semanaIdDeData(dataISO) {
  const dia = diaSemanaDeData(dataISO) // 0=domingo … 6=sábado
  if (dia === null) return null
  const [ano, mes, d] = dataISO.split('-').map(Number)
  const diff = dia === 0 ? -6 : 1 - dia
  return new Date(Date.UTC(ano, mes - 1, d + diff)).toISOString().slice(0, 10)
}

// Semana corrente em São Paulo (segunda a domingo, igual aos duelos).
export function semanaAtualId() {
  return semanaIdDeData(agoraSaoPaulo().data)
}

export function idPostCheckin(autorUid, data) {
  return `${autorUid}_${data}`
}

/**
 * Publica a postagem do check-in no feed semanal. Melhor esforço:
 * nunca lança — postagem que falhar não pode custar o check-in.
 * Id determinístico + setDoc: republicar o mesmo dia só sobrescreve
 * com os mesmos dados (sem duplicar).
 */
export async function publicarPostCheckin({ autorUid, nickname, foto, data }) {
  if (!autorUid || !data || !foto) return { sucesso: false }
  const semanaId = semanaIdDeData(data)
  if (!semanaId) return { sucesso: false }
  try {
    await setDoc(doc(db, 'feed_posts', idPostCheckin(autorUid, data)), {
      autorUid,
      nickname: typeof nickname === 'string' ? nickname.slice(0, 60) : '',
      foto,
      data,
      semanaId,
      criadoEm: new Date().toISOString(),
    })
    return { sucesso: true }
  } catch (err) {
    console.warn('Não foi possível publicar o check-in no feed semanal:', err)
    return { sucesso: false }
  }
}

/**
 * Postagens da semana corrente dos autores informados (amigos + eu),
 * mais recentes primeiro. Consultas em lotes de 7 autores: no máximo
 * 7 postagens por autor na semana (1/dia), então limit 50 nunca corta.
 * Sem orderBy (evita índice composto): ordena no cliente.
 */
export async function buscarPostsSemana(autoresUids, semanaId = semanaAtualId()) {
  const autores = [...new Set((autoresUids || []).filter(Boolean))]
  if (autores.length === 0 || !semanaId) return []
  const lotes = []
  for (let i = 0; i < autores.length; i += 7) lotes.push(autores.slice(i, i + 7))
  try {
    const snaps = await Promise.all(
      lotes.map((lote) =>
        getDocs(query(
          collection(db, 'feed_posts'),
          where('semanaId', '==', semanaId),
          where('autorUid', 'in', lote),
          limit(50)
        ))
      )
    )
    const posts = []
    snaps.forEach((snap) => snap.forEach((d) => posts.push({ id: d.id, ...d.data() })))
    posts.sort((a, b) =>
      String(b.data).localeCompare(String(a.data))
      || String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')))
    return posts
  } catch (err) {
    console.error('Erro ao buscar postagens do feed semanal:', err)
    return []
  }
}
