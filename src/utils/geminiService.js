import { GoogleGenAI } from '@google/genai'

const apiKey = import.meta.env.VITE_GEMINI_API_KEY || 'SUA_CHAVE_GEMINI_AQUI'
const ai = new GoogleGenAI({ apiKey })

export async function gerarTreinoEDietaComIA(usuarioDados) {
  const prompt = `
Você é um Personal Trainer e Nutricionista de RPG de Academia.
Gere um plano de treino semanal e um plano alimentar simples para o seguinte usuário:

Nome: ${usuarioDados?.nome || 'Atleta'}
Objetivo: ${usuarioDados?.objetivo || 'Ganho de massa muscular e saúde'}
Nível XP: ${usuarioDados?.xp || 0}
Força: ${usuarioDados?.forca || 0}
Resistência: ${usuarioDados?.resistencia || 0}

Instruções para a resposta:
Responda EXCLUSIVAMENTE em formato JSON puro, sem formatação markdown, contendo o seguinte formato exato:

{
  "treinoMensal": {
    "seg": ["Exercício 1 (Séries x Reps)", "Exercício 2"],
    "ter": ["Exercício 1", "Exercício 2"],
    "qua": ["Exercício 1", "Exercício 2"],
    "qui": ["Exercício 1", "Exercício 2"],
    "sex": ["Exercício 1", "Exercício 2"],
    "sab": ["Descanso Ativo"],
    "dom": ["Descanso"]
  },
  "planoAlimentar": {
    "cafeDaManha": "Opção de café rico em proteínas",
    "almoco": "Opção equilibrada",
    "lanche": "Lanche pré-treino",
    "jantar": "Refeição pós-treino",
    "dicaEspecial": "Dica estilo RPG"
  }
}
`

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    })

    const textoResposta = response.text.trim()
    const jsonLimpo = textoResposta.replace(/```json/g, '').replace(/```/g, '').trim()
    
    return JSON.parse(jsonLimpo)
  } catch (error) {
    console.error('Erro ao chamar Gemini API:', error)
    throw new Error('Falha ao gerar plano com a IA: ' + error.message)
  }
}
