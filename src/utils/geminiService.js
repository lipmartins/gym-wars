const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''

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
Atleta: ${usuarioDados?.nome || 'Atleta'} | Objetivo: ${usuarioDados?.objetivo || 'Hipertrofia'}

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
    "planoAlimentar": { ... }
  }
- Inclua "treinoMensal" quando o tipo for "treino" ou "ambos", e "planoAlimentar" quando o tipo for "dieta" ou "ambos".

REGRAS DE RESPOSTA (FORMATO JSON):
1. Se o usuário pedir para gerar/ajustar TREINO: preencha "tipo": "treino" e a chave "treinoMensal" com todos os dias da semana (seg, ter, qua, qui, sex, sab, dom).
2. Se o usuário pedir para gerar/ajustar DIETA/ALIMENTAÇÃO: preencha "tipo": "dieta" e a chave "planoAlimentar".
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
      const errorData = await response.json()
      throw new Error(errorData.error?.message || `Status HTTP: ${response.status}`)
    }

    const data = await response.json()
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || ''

    if (rawText) {
      // Remove cercas de markdown (```json ... ```) caso o modelo as inclua
      const jsonLimpo = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
      const parsed = JSON.parse(jsonLimpo)
      return {
        texto: parsed.texto || 'Solicitação processada com sucesso!',
        novoPlano: parsed.novoPlano || null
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
