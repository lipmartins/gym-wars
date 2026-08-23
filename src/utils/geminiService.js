import { GoogleGenerativeAI } from '@google/generative-ai'

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''
const genAI = new GoogleGenerativeAI(API_KEY)

export async function enviarMensagemChatIA(historicoMensagens, usuarioDados) {
  if (!API_KEY) {
    throw new Error('Chave VITE_GEMINI_API_KEY não configurada no ambiente.')
  }

  const model = genAI.getGenerativeModel({ model: 'gemini-3.6-flash' })

  const promptSistema = `
Você é o Mestre da IA, personal trainer e nutricionista.

Dados do usuário:
- Nome: ${usuarioDados?.nome || 'Atleta'}

REGRAS:
1. Quando o usuário pedir um treino ou plano alimentar, responda no texto APENAS com uma confirmação curta e motivadora (1 ou 2 frases no máximo). NÃO liste as refeições ou treinos no texto livre.
2. Toda a estrutura do treino/dieta deve ir EXCLUSIVAMENTE dentro do bloco JSON no final.

Determinação de tipo no JSON:
- "tipo": "treino" -> envia apenas treinoMensal.
- "tipo": "dieta" -> envia apenas planoAlimentar.
- "tipo": "ambos" -> envia treinoMensal e planoAlimentar.

Estrutura JSON esperada:
\`\`\`json
{
  "gerarPlano": true,
  "tipo": "dieta",
  "planoAlimentar": {
    "cafeDaManha": "3 ovos mexidos + 2 fatias de pão integral com aveia + 1 banana",
    "almoco": "150g de peito de frango + 150g de arroz integral + feijão + salada",
    "lanche": "Iogurte natural com 1 dose de Whey Protein + 30g de aveia",
    "jantar": "150g de patinho moído + 150g de batata doce + legumes",
    "dicaEspecial": "Mantenha a hidratação acima de 3L/dia."
  }
}
\`\`\`
  `

  const conversacao = historicoMensagens.map(m => `${m.sender === 'user' ? 'Usuário' : 'Mestre'}: ${m.text}`).join('\n')
  const promptFinal = `${promptSistema}\n\nHistórico da Conversa:\n${conversacao}\n\nMestre:`

  const result = await model.generateContent(promptFinal)
  const responseText = result.response.text()

  const matchJson = responseText.match(/```json\n([\s\S]*?)\n```/) || responseText.match(/```([\s\S]*?)```/)
  
  let novoPlano = null
  let textoLimpo = responseText

  if (matchJson) {
    try {
      const conteudoJson = JSON.parse(matchJson[1].trim())
      if (conteudoJson.gerarPlano) {
        novoPlano = conteudoJson
      }
      textoLimpo = responseText.replace(/```json\n[\s\S]*?\n```/g, '').replace(/```[\s\S]*?```/g, '').trim()
    } catch (e) {
      console.warn('Erro ao parsear JSON da IA:', e)
    }
  }

  return {
    texto: textoLimpo,
    novoPlano
  }
}
