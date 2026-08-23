import { GoogleGenerativeAI } from '@google/generative-ai'

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''
const genAI = new GoogleGenerativeAI(API_KEY)

export async function enviarMensagemChatIA(historicoMensagens, usuarioDados) {
  if (!API_KEY) {
    throw new Error('Chave VITE_GEMINI_API_KEY não configurada no ambiente.')
  }

  const model = genAI.getGenerativeModel({ model: 'gemini-3.6-flash' })

  const promptSistema = `
Você é o Mestre da IA, um assistente virtual especialista em personal training e nutrição esportiva.
Seu objetivo é conversar de forma amigável com o usuário e gerar seu plano de treino e alimentação.

Dados do usuário atual:
- Nome: ${usuarioDados?.nome || 'Atleta'}
- Objetivo: ${usuarioDados?.objetivo || 'Ganho de massa / Saúde'}
- Nível: ${usuarioDados?.nivel || 'Iniciante'}

REGRA CRÍTICA:
Se a mensagem do usuário solicitar um treino, dieta, hipertrofia, emagrecimento ou plano, você OBRIGATORIAMENTE deve incluir no FINAL da sua resposta o bloco JSON preenchido abaixo.

Formato do JSON OBRIGATÓRIO:
\`\`\`json
{
  "gerarPlano": true,
  "treinoMensal": {
    "seg": ["Supino Reto 4x10", "Desenvolvimento Halteres 3x12"],
    "ter": ["Puxada Frontal 4x10", "Rosca Direta 3x12"],
    "qua": ["Agachamento Livre 4x10", "Cadeira Extensora 3x12"],
    "qui": ["Elevação Lateral 4x12", "Tríceps Testa 3x12"],
    "sex": ["Stiff 4x10", "Leg Press 4x12"],
    "sab": [],
    "dom": []
  },
  "planoAlimentar": {
    "cafeDaManha": "Ovos mexidos com aveia e pão integral",
    "almoco": "Arroz, feijão, frango grelhado e salada verde",
    "lanche": "Iogurte natural com banana e whey",
    "jantar": "Carne moída com mandioca e legumes",
    "dicaEspecial": "Beba pelo menos 3 litros de água por dia."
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
