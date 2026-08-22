export async function gerarTreinoEDietaComIA(usuarioDados) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY || ''

  if (!apiKey) {
    throw new Error('Chave da API não encontrada nas variáveis de ambiente.')
  }

  const prompt = `
Você é um Personal Trainer e Nutricionista de RPG de Academia.
Gere um plano de treino semanal e um plano alimentar simples para o seguinte usuário:

Nome: ${usuarioDados?.nome || 'Atleta'}
Objetivo: ${usuarioDados?.objetivo || 'Emagrecer'}
Nível XP: ${usuarioDados?.xp || 0}
Força: ${usuarioDados?.forca || 0}
Resistência: ${usuarioDados?.resistencia || 0}

Instruções para a resposta:
Responda EXCLUSIVAMENTE em formato JSON puro, sem formatação markdown (sem \`\`\`json), contendo o seguinte formato exato:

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
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    )

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      console.error('Detalhes do Erro da API:', errorData)
      throw new Error(errorData?.error?.message || `Erro HTTP! status: ${response.status}`)
    }

    const data = await response.json()
    const textoResposta = data.candidates[0].content.parts[0].text.trim()
    const jsonLimpo = textoResposta.replace(/```json/g, '').replace(/```/g, '').trim()

    return JSON.parse(jsonLimpo)
  } catch (error) {
    console.error('Erro ao chamar Gemini API:', error)
    throw new Error('Falha ao gerar plano com a IA: ' + error.message)
  }
}
