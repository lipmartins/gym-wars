import { GoogleGenerativeAI } from '@google/generative-ai'

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''
const genAI = new GoogleGenerativeAI(API_KEY)

export async function enviarMensagemChatIA(historicoMensagens, usuarioDados) {
  if (!API_KEY) {
    throw new Error('Chave VITE_GEMINI_API_KEY não configurada no ambiente.')
  }

  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' })

  const promptSistema = `
Você é o Mestre da IA, personal trainer e nutricionista especialista em alta performance.

Dados do usuário:
- Nome: ${usuarioDados?.nome || 'Atleta'}
- Objetivo: ${usuarioDados?.objetivo || 'Hipertrofia'}
- Treino Atual: ${JSON.stringify(usuarioDados?.treinoMensal || usuarioDados?.treinoAtual || {})}
- Dieta Atual: ${JSON.stringify(usuarioDados?.planoAlimentar || {})}

REGRAS RÍGIDAS DE RESPOSTA (FORMATO JSON OBRIGATÓRIO):
1. Você DEVE responder APENAS um objeto JSON válido, sem texto fora dele.
2. No campo "texto", inclua uma mensagem curta, motivadora e direta para o usuário (máximo 2 frases). NÃO liste exercícios ou alimentos no campo "texto".
3. Se o usuário pedir para criar, alterar ou ajustar o treino ou a dieta, preencha o objeto "novoPlano". Se for apenas uma dúvida geral ou conversa formal, defina "novoPlano": null.

ESTRUTURA ESPERADA DO JSON:
{
  "texto": "Sua mensagem curta aqui.",
  "novoPlano": {
    "gerarPlano": true,
    "tipo": "treino",
    "treinoMensal": {
      "seg": ["Exercício 1 (4x10)", "Exercício 2 (3x12)"],
      "ter": ["Exercício 1 (4x10)", "Exercício 2 (3x12)"],
      "qua": ["Exercício 1 (4x10)", "Exercício 2 (3x12)"],
      "qui": ["Exercício 1 (4x10)", "Exercício 2 (3x12)"],
      "sex": ["Exercício 1 (4x10)", "Exercício 2 (3x12)"],
      "sab": [],
      "dom": []
    },
    "planoAlimentar": {
      "cafeDaManha": "Café da manhã personalizado",
      "almoco": "Almoço personalizado",
      "lanche": "Lanche personalizado",
      "jantar": "Jantar personalizado",
      "dicaEspecial": "Dica de hidratação ou suplementação"
    }
  }
}

Valores válidos para "tipo": "treino" | "dieta" | "ambos".
  `

  // Mapeamento mantendo a estrutura da conversa para manter o contexto
  const conversacao = historicoMensagens
    .map((m) => `${m.sender === 'user' ? 'Usuário' : 'Mestre'}: ${m.text}`)
    .join('\n')

  const promptFinal = `${promptSistema}\n\nHistórico da Conversa:\n${conversacao}\n\nMestre:`

  try {
    const result = await model.generateContent(promptFinal)
    let rawText = result.response.text()

    // Tratamento de segurança: remove crases de blocos de código (```json ... ```) caso o modelo retorne
    rawText = rawText
      .replace(/```json/g, '')
      .replace(/```/g, '')
      .trim()

    const jsonParsed = JSON.parse(rawText)

    let novoPlano = null
    if (jsonParsed.novoPlano && jsonParsed.novoPlano.gerarPlano) {
      novoPlano = jsonParsed.novoPlano
    }

    return {
      texto: jsonParsed.texto || 'Treino atualizado com sucesso!',
      novoPlano: novoPlano
    }
  } catch (e) {
    console.error('Erro ao processar resposta da IA:', e)
    return {
      texto: 'Desculpe, tive um problema para estruturar seu treino. Pode tentar novamente?',
      novoPlano: null
    }
  }
}
