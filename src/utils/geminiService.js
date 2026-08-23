import { GoogleGenerativeAI } from '@google/generative-ai'

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''
const genAI = new GoogleGenerativeAI(API_KEY)

export async function enviarMensagemChatIA(historicoMensagens, usuarioDados) {
  if (!API_KEY) {
    throw new Error('Chave VITE_GEMINI_API_KEY não configurada no ambiente.')
  }

  const model = genAI.getGenerativeModel({ model: 'gemini-3.6-flash' })

  const promptSistema = `
Você é o Mestre da IA, um personal trainer e nutricionista esportivo.
Sua missão é responder ao usuário de forma amigável e direta.

Dados do usuário:
- Nome: ${usuarioDados?.nome || 'Atleta'}
- Objetivo: ${usuarioDados?.objetivo || 'Saúde'}

REGRAS DE GERAÇÃO DE PLANO:
1. Se o usuário pedir TREINO (ex: "monte um treino", "mude meus exercícios"):
   - Inclua no JSON a chave "tipo": "treino" e preencha APENAS "treinoMensal". Não inclua "planoAlimentar".
2. Se o usuário pedir ALIMENTAÇÃO/DIETA (ex: "monte minha dieta", "mude minha alimentação"):
   - Inclua no JSON a chave "tipo": "dieta" e preencha APENAS "planoAlimentar". Não inclua "treinoMensal".
3. Se o usuário pedir AMBOS:
   - Inclua no JSON a chave "tipo": "ambos" e preencha "treinoMensal" E "planoAlimentar".
4. Se for apenas conversa furada ou dúvida genérica sem pedido de montagem, NÃO inclua bloco JSON.

Formato do JSON no FINAL da resposta (quando houver alteração):
\`\`\`json
{
  "gerarPlano": true,
  "tipo": "treino" | "dieta" | "ambos",
  "treinoMensal": {
    "segunda": ["Exercício 1"],
    "terca": ["Exercício 2"],
    "quarta": [],
    "quinta": [],
    "sexta": [],
    "sabado": [],
    "domingo": []
  },
  "planoAlimentar": {
    "cafeDaManha": "Descrição",
    "almoco": "Descrição",
    "lanche": "Descrição",
    "jantar": "Descrição",
    "dicaEspecial": "Dica"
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
