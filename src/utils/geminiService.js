// Lê a chave do ambiente .env ou utiliza o fallback
const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || 'AQ.Ab8RN6LYgZo6aVOdy_qIR7s2H20-w-aTQOBwWezCwRmZuHI2Gg'

export async function enviarMensagemChatIA(historicoMensagens, usuarioDados) {
  if (!API_KEY) {
    console.error('ERRO: VITE_GEMINI_API_KEY não configurada.')
    return {
      texto: '⚠️ Chave de API da IA não foi configurada.',
      novoPlano: null
    }
  }

  const promptSistema = `
Você é o Mestre da IA, personal trainer e nutricionista especialista em alta performance.
Atleta: ${usuarioDados?.nome || 'Atleta'} | Objetivo: ${usuarioDados?.objetivo || 'Hipertrofia'}

REGRAS RÍGIDAS DE RESPOSTA:
1. Responda APENAS um objeto JSON válido.
2. Não insira nenhum texto fora da estrutura JSON.

FORMATO OBRIGATÓRIO DO JSON:
{
  "texto": "Sua resposta curta e motivadora ao atleta (máximo 2 frases).",
  "novoPlano": {
    "gerarPlano": true,
    "tipo": "treino",
    "treinoMensal": {
      "seg": ["Exercício 1 (4x10)", "Exercício 2 (3x12)"],
      "ter": ["Exercício 1 (4x10)", "Exercício 2 (3x12)"],
      "qua": ["Exercício 1 (4x10)"],
      "qui": ["Exercício 1 (4x10)"],
      "sex": ["Exercício 1 (4x10)"],
      "sab": [],
      "dom": []
    }
  }
}

Se for apenas uma dúvida ou conversa simples sem pedir mudança de treino/dieta, defina "novoPlano": null.
`

  const ultimaMensagem = historicoMensagens[historicoMensagens.length - 1]?.text || ''
  const promptFinal = `${promptSistema}\n\nSolicitação do Usuário: "${ultimaMensagem}"`

  // Endpoint atualizado utilizando gemini-2.5-flash e header x-goog-api-key
  const URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`

  try {
    const response = await fetch(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': API_KEY
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: promptFinal }]
          }
        ]
      })
    })

    if (!response.ok) {
      const errorData = await response.json()
      console.error('Erro retornado pela API do Gemini:', errorData)
      throw new Error(errorData.error?.message || `Status HTTP: ${response.status}`)
    }

    const data = await response.json()
    const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text || ''

    // Isola o JSON da resposta da IA
    const matchJson = responseText.match(/\{[\s\S]*\}/)

    if (matchJson) {
      const jsonParsed = JSON.parse(matchJson[0])
      return {
        texto: jsonParsed.texto || 'Treino gerado com sucesso!',
        novoPlano: jsonParsed.novoPlano || null
      }
    }

    return {
      texto: responseText.replace(/```[a-z]*/g, '').trim() || 'Processado com sucesso!',
      novoPlano: null
    }

  } catch (error) {
    console.error('Erro na requisição para o Gemini:', error)
    return {
      texto: `Erro ao comunicar com a IA: ${error.message || 'Falha de conexão.'}`,
      novoPlano: null
    }
  }
}
