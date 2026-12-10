const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''

import { nomeExibicao } from './firestoreHelpers'

/**
 * Envia mensagem para a API do Gemini e retorna a resposta formatada juntamente com novo plano se solicitado.
 * @param {Array<{role: string, text: string}>} historicoMensagens 
 * @param {Object} usuarioDados 
 * @returns {Promise<{texto: string, novoPlano: Object|null}>}
 */
export async function enviarMensagemChatIA(historicoMensagens = [], usuarioDados = {}) {
  if (!API_KEY) {
    return {
      texto: '⚠️ Chave de API da IA não foi configurada no ambiente.',
      novoPlano: null
    }
  }

  const promptSistema = `
Você é o Mestre da IA, personal trainer e nutricionista de alta performance.
Atleta: ${nomeExibicao(usuarioDados)} | Objetivo: ${usuarioDados?.objetivo || 'Hipertrofia'}

RESPONDA SEMPRE COM JSON PURO, SEM TEXTO FORA DO JSON, NESTE FORMATO:
{
  "texto": "resposta em texto para o atleta",
  "novoPlano": null
}
- "texto": a resposta em texto para o atleta.
- "novoPlano": null para perguntas gerais; ou um objeto quando o usuário pedir para gerar/ajustar treino ou dieta:
  {
    "tipo": "treino" | "dieta" | "ambos",
    "treinoMensal": { "seg": [...], "ter": [...], "qua": [...], "qui": [...], "sex": [...], "sab": [...], "dom": [...] },
    "planoAlimentar": {
      "cafeDaManha": "texto do café da manhã",
      "almoco": "texto do almoço",
      "lanche": "texto do lanche da tarde",
      "jantar": "texto do jantar",
      "ceia": "texto da ceia",
      "dicaEspecial": "dica do nutricionista"
    }
  }
- Inclua "treinoMensal" quando o tipo for "treino" ou "ambos", e "planoAlimentar" quando o tipo for "dieta" ou "ambos".

REGRAS DE RESPOSTA (FORMATO JSON):
1. Se o usuário pedir para gerar/ajustar TREINO: preencha "tipo": "treino" e a chave "treinoMensal" com todos os dias da semana (seg, ter, qua, qui, sex, sab, dom).
2. Se o usuário pedir para gerar/ajustar DIETA/ALIMENTAÇÃO: preencha "tipo": "dieta" e a chave "planoAlimentar" usando EXATAMENTE estas chaves: "cafeDaManha", "almoco", "lanche", "jantar", "ceia" e "dicaEspecial" — nunca use "refeicao1", "refeicao2" etc.
3. Se pedir ambos: preencha "tipo": "ambos" e envie ambas as chaves.
4. Para perguntas gerais, dúvidas ou conversas simples, defina "novoPlano": null.
`

  // Mapeia histórico mantendo o formato aceito pela API do Gemini.
  // As telas enviam mensagens como { sender: 'user' | 'ia', text }.
  const contents = [
    {
      role: 'user',
      parts: [{ text: promptSistema }]
    },
    ...historicoMensagens.map((msg) => {
      const papel = msg.role || (msg.sender === 'ia' ? 'model' : 'user')
      return {
        role: papel === 'model' || papel === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.text || msg.content || '' }]
      }
    })
  ]

  // Modelo atualizado para gemini-3.5-flash-lite (o gemini-2.5-flash deixou de estar disponível para chaves/projetos novos — a API retorna 404)
  const URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`

  try {
    const response = await fetch(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': API_KEY
      },
      body: JSON.stringify({
        contents,
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.7
        }
      })
    })

    if (!response.ok) {
      // O corpo do erro pode não ser JSON (p. ex. erro de rede/proxy) —
      // se response.json() lançar, o erro original seria mascarado.
      let detalhe = ''
      try {
        const errorData = await response.json()
        detalhe = errorData.error?.message || ''
      } catch {
        try { detalhe = await response.text() } catch { detalhe = '' }
      }
      throw new Error(detalhe || `Status HTTP: ${response.status}`)
    }

    const data = await response.json()
    const candidate = data.candidates?.[0] || null
    const rawText = candidate?.content?.parts?.[0]?.text || ''

    if (rawText) {
      // Remove cercas de markdown (```json ... ```) caso o modelo as inclua
      const jsonLimpo = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
      let parsed = null
      try {
        parsed = JSON.parse(jsonLimpo)
      } catch {
        // Fallback: o modelo às vezes envolve o JSON em texto — extrai o
        // maior trecho entre a primeira "{" e a última "}" e tenta de novo.
        const inicio = jsonLimpo.indexOf('{')
        const fim = jsonLimpo.lastIndexOf('}')
        if (inicio >= 0 && fim > inicio) {
          try { parsed = JSON.parse(jsonLimpo.slice(inicio, fim + 1)) } catch { parsed = null }
        }
      }
      if (parsed) {
        return {
          texto: parsed.texto || 'Solicitação processada com sucesso!',
          novoPlano: parsed.novoPlano || null
        }
      }
      // O modelo respondeu texto válido, mas não no formato JSON esperado:
      // mostra o texto em vez de descartar a resposta.
      return { texto: rawText, novoPlano: null }
    }

    // Sem texto na resposta: pode ser bloqueio por segurança ou fim
    // anômalo — informa o motivo em vez do erro genérico.
    const bloqueio = data.promptFeedback?.blockReason || candidate?.finishReason
    if (bloqueio && bloqueio !== 'STOP') {
      return {
        texto: '⚠️ A IA não pôde responder a esse pedido (conteúdo bloqueado). Tente reformular a pergunta.',
        novoPlano: null
      }
    }

    return {
      texto: 'Não foi possível interpretar a resposta da IA.',
      novoPlano: null
    }
  } catch (error) {
    console.error('Erro ao comunicar com a API do Gemini:', error)
    return {
      texto: '⚠️ Não consegui processar o pedido. Tente novamente em instantes.',
      novoPlano: null
    }
  }
}
