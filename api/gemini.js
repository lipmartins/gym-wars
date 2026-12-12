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
import { getDb, validarIdToken } from './_lib.js'

const MODELO = 'gemini-3.5-flash-lite'
const LIMITE_CHAMADAS_POR_DIA = 30
const JANELA_RATE_LIMIT_MS = 24 * 60 * 60 * 1000
// Prompt de sistema + até 10 mensagens de histórico (teto do cliente).
const MAX_CONTEUDOS = 11
const MAX_CARACTERES_POR_TEXTO = 6000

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

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ erro: 'Método não permitido.' })
  }
  try {
    const uid = await validarIdToken(req)

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      console.error('GEMINI_API_KEY não configurada')
      return res.status(500).json({ erro: 'IA indisponível no momento. Tente mais tarde.' })
    }

    const contents = validarConteudos(req.body?.contents)
    if (!contents) {
      return res.status(400).json({ erro: 'Mensagem inválida.' })
    }

    await aplicarRateLimit(getDb(), uid)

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
          },
        }),
      }
    )

    if (!resposta.ok) {
      // Não repassa o erro do Google (pode conter detalhe da chave/
      // projeto) — loga no servidor e devolve mensagem genérica.
      const detalhe = await resposta.text().catch(() => '')
      console.error('Gemini respondeu', resposta.status, detalhe.slice(0, 300))
      return res.status(502).json({ erro: 'A IA não respondeu agora. Tente novamente em instantes.' })
    }

    const data = await resposta.json()
    const candidate = data.candidates?.[0] || null
    return res.status(200).json({
      texto: candidate?.content?.parts?.[0]?.text || '',
      bloqueio: data.promptFeedback?.blockReason || candidate?.finishReason || null,
    })
  } catch (err) {
    // (35) Erro interno nunca vaza ao cliente: err.message cru pode
    // conter detalhe de Firestore/Google/configuração. Só as mensagens
    // controladas de 401 (sessão), 403 (anônimo/e-mail não verificado,
    // item 34) e 429 (rate limit) são repassadas; o resto vira texto
    // genérico e o detalhe real fica só no log do servidor.
    const status = err?.status || 500
    console.error('Erro em /api/gemini:', err)
    const mensagem =
      status === 401 || status === 403 || status === 429
        ? err.message || 'Erro ao falar com a IA.'
        : 'A IA não respondeu agora. Tente novamente em instantes.'
    return res.status(status).json({ erro: mensagem })
  }
}
