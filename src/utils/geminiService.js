import { GoogleGenerativeAI } from '@google/generative-ai'

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''
const genAI = new GoogleGenerativeAI(API_KEY)

export async function enviarMensagemChatIA(historicoMensagens, usuarioDados) {
  if (!API_KEY) {
    throw new Error('Chave VITE_GEMINI_API_KEY não configurada no ambiente.')
  }

  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' })

  const promptSistema = `
Você é o Mestre da IA, personal trainer e nutricionista.
Atleta: ${usuarioDados?.nome || 'Atleta'} | Objetivo: ${usuarioDados?.objetivo || 'Hipertrofia'}

REGRAS RÍGIDAS DE RESPOSTA:
1. Responda ESTRITAMENTE em formato JSON.
2. Não adicione nenhum texto conversacional fora da estrutura JSON.

ESQUEMA JSON DE RESPOSTA:
{
  "texto": "Mensagem curta de confirmação (máximo 2 frases).",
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

Se o usuário não pediu alterações na rotina de treino ou dieta, defina "novoPlano": null.
`

  const ultimaMensagem = historicoMensagens[historicoMensagens.length - 1]?.text || ''
  const promptFinal = `${promptSistema}\n\nPedido do Usuário: ${ultimaMensagem}`

  try {
    const result = await model.generateContent(promptFinal)
    const responseText = result.response.text() || ''

    // Extrai com segurança o bloco JSON ignorando crases ou texto ao redor
    const matchJson = responseText.match(/\{[\s\S]*\}/)

    if (matchJson) {
      const jsonParsed = JSON.parse(matchJson[0])
      return {
        texto: jsonParsed.texto || 'Treino atualizado com sucesso!',
        novoPlano: jsonParsed.novoPlano || null
      }
    }

    // Retorno fallback caso a IA responda em texto puro
    return {
      texto: responseText.replace(/```[a-z]*/g, '').trim(),
      novoPlano: null
    }
  } catch (e) {
    console.error('Erro no geminiService:', e)
    return {
      texto: 'Tive um pequeno problema ao estruturar seu treino. Pode tentar novamente?',
      novoPlano: null
    }
  }
}
