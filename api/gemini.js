// POST /api/gemini
// Proxy do Assistente IA (Gemini) — a chave fica SÓ no servidor
// (GEMINI_API_KEY na Vercel), nunca no bundle do site. Antes a chave
// ia embutida no JS (VITE_GEMINI_API_KEY) e qualquer pessoa podia
// extraí-la e usar a cota por fora do app.
//
// Proteções:
//  - exige login (ID Token do Firebase validado, mesmo caminho da
//    compra de moedas);
//  - modelo e parâmetros de geração fixos no servidor — o cliente só
//    manda o conteúdo da conversa, validado em forma e tamanho;
//  - rate limit por usuário no servidor (30 chamadas/dia), além do
//    limite de 20/dia que o cliente já aplica como cortesia.
//
// Robustez (14 dez 2026): o dono recebeu o erro genérico do cliente
// num pedido comum de treino. As causas prováveis eram transitórias
// do lado do Google (429 de cota/503 de sobrecarga) ou resposta
// truncada/vazia — e nenhuma tinha retry nem mensagem própria.
// Agora: retry único com backoff curto em 429/500/503 e em
// MAX_TOKENS/texto vazio (2ª tentativa pedindo resposta enxuta),
// maxOutputTokens explícito, timeout por tentativa e mensagens de
// erro distintas por causa, sem expor detalhe interno.
import { getDb, validarIdToken } from './_lib.js'

const MODELO = 'gemini-3.5-flash-lite'
const LIMITE_CHAMADAS_POR_DIA = 30
const JANELA_RATE_LIMIT_MS = 24 * 60 * 60 * 1000
// Prompt de sistema + até 10 mensagens de histórico (teto do cliente).
const MAX_CONTEUDOS = 11
const MAX_CARACTERES_POR_TEXTO = 6000
// Plano semanal completo (7 dias + dieta) em JSON cabe folgado em
// ~4-6k tokens; 8192 evita truncamento sem abrir custo descontrolado
// (o rate limit diário continua sendo o teto real de gasto).
const MAX_TOKENS_SAIDA = 8192
// Timeout por tentativa: sem ele, um Gemini pendurado segurava a
// função até o timeout da Vercel e o cliente via só erro genérico.
const TIMEOUT_TENTATIVA_MS = 25000
const ESPERA_RETRY_MS = 1200

const dormir = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Rate limit por uid em rateLimits/gemini_{uid} (transação, mesmo
// padrão de criar-pagamento-moedas). Lança 429 ao estourar.
async function aplicarRateLimit(db, uid) {
  const ref = db.doc(`rateLimits/gemini_${uid}`)
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const agora = Date.now()
    const dados = snap.exists ? snap.data() || {} : {}
    const janelaInicio = Date.parse(dados.janelaInicio || '')
    const janelaValida = Number.isFinite(janelaInicio) && agora - janelaInicio < JANELA_RATE_LIMIT_MS
    const contagem = janelaValida ? Number(dados.contagem) || 0 : 0
    if (contagem >= LIMITE_CHAMADAS_POR_DIA) {
      const err = new Error('Limite diário de mensagens da IA atingido. Volte amanhã!')
      err.status = 429
      err.codigo = 'limite_diario'
      throw err
    }
    tx.set(ref, {
      janelaInicio: janelaValida ? dados.janelaInicio : new Date(agora).toISOString(),
      contagem: contagem + 1,
      atualizadoEm: new Date(agora).toISOString(),
    })
  })
}

// Valida e sanitiza o contents vindo do cliente: só role user/model e
// um texto por item, com teto de tamanho. Qualquer outra forma é
// rejeitada — o proxy não repassa payload arbitrário para o Google.
function validarConteudos(contents) {
  if (!Array.isArray(contents) || contents.length === 0 || contents.length > MAX_CONTEUDOS) return null
  const limpos = []
  for (const item of contents) {
    const role = item?.role === 'model' ? 'model' : item?.role === 'user' ? 'user' : null
    const texto = item?.parts?.[0]?.text
    if (!role || typeof texto !== 'string' || texto.length === 0 || texto.length > MAX_CARACTERES_POR_TEXTO) {
      return null
    }
    limpos.push({ role, parts: [{ text: texto }] })
  }
  return limpos
}

// Uma chamada ao Gemini. Devolve { status, texto, finishReason,
// blockReason } sem lançar por status HTTP; lança só em falha de
// rede/timeout (o chamador decide o retry).
async function chamarGemini(apiKey, contents) {
  const controlador = new AbortController()
  const timer = setTimeout(() => controlador.abort(), TIMEOUT_TENTATIVA_MS)
  try {
    const resposta = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents,
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.7,
            maxOutputTokens: MAX_TOKENS_SAIDA,
          },
        }),
        signal: controlador.signal,
      }
    )
    if (!resposta.ok) {
      // Não repassa o erro do Google (pode conter detalhe da chave/
      // projeto) — loga só o status e um trecho curto no servidor.
      const detalhe = await resposta.text().catch(() => '')
      console.error('[gemini] status', resposta.status, detalhe.slice(0, 200))
      return { status: resposta.status, texto: '', finishReason: null, blockReason: null }
    }
    const data = await resposta.json()
    const candidate = data.candidates?.[0] || null
    return {
      status: 200,
      texto: candidate?.content?.parts?.[0]?.text || '',
      finishReason: candidate?.finishReason || null,
      blockReason: data.promptFeedback?.blockReason || null,
    }
  } finally {
    clearTimeout(timer)
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ erro: 'Método não permitido.', codigo: 'metodo' })
  }
  try {
    const uid = await validarIdToken(req)

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      console.error('[gemini] GEMINI_API_KEY não configurada')
      return res.status(500).json({ erro: 'IA indisponível no momento. Tente mais tarde.', codigo: 'config' })
    }

    const contents = validarConteudos(req.body?.contents)
    if (!contents) {
      return res.status(400).json({ erro: 'Mensagem inválida.', codigo: 'validacao' })
    }

    await aplicarRateLimit(getDb(), uid)

    // Tentativa 1 + retry único. Retry em: sobrecarga/cota do Google
    // (429/500/503), falha de rede/timeout, e resposta truncada
    // (MAX_TOKENS) ou vazia sem bloqueio — nesses dois últimos, a 2ª
    // tentativa pede explicitamente uma resposta mais enxuta.
    let resultado = null
    let ultimoErroRede = null
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      const conteudosTentativa = tentativa === 2 && resultado?.precisaEnxutar
        ? [...contents, { role: 'user', parts: [{ text: 'Sua resposta anterior foi cortada. Responda de novo, bem mais enxuto: texto curto e plano só com nomes de exercícios e séries, sem explicações longas. Mantenha o mesmo formato JSON.' }] }]
        : contents
      try {
        resultado = await chamarGemini(apiKey, conteudosTentativa)
        ultimoErroRede = null
      } catch (errRede) {
        ultimoErroRede = errRede
        resultado = null
        console.error('[gemini] falha de rede/timeout na tentativa', tentativa, errRede?.name || 'erro')
      }
      if (resultado?.status === 200) {
        const truncada = resultado.finishReason === 'MAX_TOKENS'
        const vazia = !resultado.texto && !resultado.blockReason
        if ((truncada || vazia) && tentativa === 1) {
          console.error('[gemini] resposta', truncada ? 'truncada (MAX_TOKENS)' : 'vazia', '— retry enxuto')
          resultado.precisaEnxutar = true
          await dormir(ESPERA_RETRY_MS)
          continue
        }
        break
      }
      const status = resultado?.status
      const transitorio = !resultado || status === 429 || status === 500 || status === 503
      if (transitorio && tentativa === 1) {
        await dormir(ESPERA_RETRY_MS)
        continue
      }
      break
    }

    if (!resultado || resultado.status !== 200) {
      const status = resultado?.status
      if (status === 429) {
        return res.status(503).json({
          erro: 'A IA está sobrecarregada agora (limite do serviço). Aguarde um minuto e tente de novo.',
          codigo: 'ia_sobrecarregada',
        })
      }
      console.error('[gemini] falha final', status || ultimoErroRede?.name || 'sem resposta')
      return res.status(502).json({
        erro: 'A IA não respondeu agora. Toque em "Tentar de novo" em instantes.',
        codigo: 'ia_indisponivel',
      })
    }

    if (!resultado.texto && !resultado.blockReason) {
      console.error('[gemini] texto vazio após retry, finishReason', resultado.finishReason)
      return res.status(502).json({
        erro: 'A IA devolveu uma resposta vazia. Toque em "Tentar de novo" ou reformule o pedido.',
        codigo: 'resposta_vazia',
      })
    }

    return res.status(200).json({
      texto: resultado.texto,
      bloqueio: resultado.blockReason || resultado.finishReason || null,
    })
  } catch (err) {
    // Erro interno nunca vaza ao cliente: err.message cru pode conter
    // detalhe de Firestore/Google/configuração. Só as mensagens
    // controladas de 401 (sessão), 403 (anônimo/e-mail não verificado)
    // e 429 (limite diário) são repassadas, com código próprio para o
    // cliente mostrar a mensagem certa; o resto vira texto genérico e
    // o detalhe real fica só no log do servidor.
    const status = err?.status || 500
    console.error('[gemini] erro no handler, status', status, err?.codigo || err?.name || '')
    if (status === 401) {
      return res.status(401).json({ erro: 'Sua sessão expirou. Saia e entre de novo para usar a IA.', codigo: 'sessao' })
    }
    if (status === 403) {
      return res.status(403).json({ erro: err.message || 'Confirme seu e-mail para usar a IA.', codigo: 'acesso' })
    }
    if (status === 429) {
      return res.status(429).json({ erro: err.message, codigo: 'limite_diario' })
    }
    return res.status(status).json({ erro: 'A IA não respondeu agora. Tente novamente em instantes.', codigo: 'interno' })
  }
}
