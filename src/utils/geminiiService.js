const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''

export async function enviarMensagemChatIA(historicoMensagens, usuarioDados) {
  if (!API_KEY) {
    return {
      texto: '⚠️ Chave de API da IA não foi configurada no ambiente.',
      novoPlano: null
    }
  }

  const promptSistema = `
Você é o Mestre da IA, personal trainer e nutricionista de alta performance.
Atleta: ${usuarioDados?.nome || 'Atleta'} | Objetivo: ${usuarioDados?.objetivo || 'Hipertrofia'}

INSTRUÇÃO DE RESPOSTA (OBRIGATÓRIO FORMATO JSON):
Você deve responder ESTRITAMENTE em formato JSON válido, sem qualquer texto fora das chaves.

ESTRUTURA JSON ESPERADA:
{
  "texto": "Sua resposta direta, motivadora ou explicativa para o usuário.",
  "novoPlano": null | {
    "tipo": "treino" | "dieta" | "ambos",
    "treinoMensal": {
      "seg": ["Exercício 1 (4x10)", "Exercício 2 (3x12)"],
      "ter": ["Exercício 1 (4x10)"],
      "qua": ["Exercício 1 (4x10)"],
      "qui": ["Exercício 1 (4x10)"],
      "sex": ["Exercício 1 (4x10)"],
      "sab": [],
      "dom": []
    },
    "planoAlimentar": {
      "cafeDaManha": "Descrição do café",
      "almoco": "Descrição do almoço",
      "lanche": "Descrição do lanche",
      "jantar": "Descrição do jantar",
      "dicaEspecial": "Dica nutricional curta"
    }
  }
}

REGRAS:
1. Se o usuário pedir para gerar/ajustar TREINO: preencha "tipo": "treino" e a chave "treinoMensal" com todos os dias (seg, ter, qua, qui, sex, sab, dom).
2. Se o usuário pedir para gerar/ajustar DIETA/ALIMENTAÇÃO: preencha "tipo": "dieta" e a chave "planoAlimentar".
3. Se pedir ambos: preencha "tipo": "ambos" e envie ambas as chaves.
4. Para perguntas gerais, dúvidas ou conversas simples, defina "novoPlano": null.
`

  const ultimaMensagem = historicoMensagens[historicoMensagens.length - 1]?.text || ''
  const promptFinal = `${promptSistema}\n\nSolicitação do Usuário: "${ultimaMensagem}"`

  const URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`

  try {
    const response = await fetch(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': API_KEY
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptFinal }] }]
      })
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error?.message || `Status: ${response.status}`)
    }

    const data = await response.json()
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || ''
    const matchJson = rawText.match(/\{[\s\S]*\}/)

    if (matchJson) {
      const parsed = JSON.parse(matchJson[0])
      return {
        texto: parsed.texto || 'Solicitação processada com sucesso!',
        novoPlano: parsed.novoPlano || null
      }
    }

    return {
      texto: rawText.replace(/```[a-z]*/g, '').trim(),
      novoPlano: null
    }
  } catch (error) {
    console.error('Erro Gemini API:', error)
    return {
      texto: `⚠️ Não consegui processar o pedido. Tente novamente em instantes.`,
      novoPlano: null
    }
  }
}
