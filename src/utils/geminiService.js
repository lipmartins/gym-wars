export async function enviarMensagemChatIA(historicoMensagens, usuarioDados) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY || ''

  if (!apiKey) {
    throw new Error('Chave da API não encontrada nas variáveis de ambiente.')
  }

  const systemInstruction = `
Você é o Mestre da IA, um Personal Trainer e Nutricionista em um RPG de Academia.
Seu objetivo é conversar amigavelmente com o atleta, entender sua rotina, dores, preferências alimentares e objetivos de treino.

Nome do Atleta: ${usuarioDados?.nome || 'Atleta'}
Objetivo Atual: ${usuarioDados?.objetivo || 'Geral'}

INSTRUÇÕES IMPORTANTES:
1. Converse normalmente com o usuário tirando dúvidas e fazendo perguntas relevantes.
2. QUANDO e SOMENTE QUANDO o usuário concordar com a proposta ou pedir para gerar/atualizar o treino e dieta, adicione no final da sua resposta o bloco de dados exatamente nesta estrutura:

---PLANO_JSON---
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
    "cafeDaManha": "Opção rica em proteínas",
    "almoco": "Refeição equilibrada",
    "lanche": "Lanche pré-treino",
    "jantar": "Refeição pós-treino",
    "dicaEspecial": "Dica estilo RPG"
  }
}
---FIM_PLANO_JSON---
`

  // Prepara as mensagens no formato da API Gemini
  const contents = [
    { role: 'user', parts: [{ text: systemInstruction }] },
    ...historicoMensagens.map(msg => ({
      role: msg.sender === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }]
    }))
  ]

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents }),
      }
    )

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      throw new Error(errorData?.error?.message || `Erro HTTP! status: ${response.status}`)
    }

    const data = await response.json()
    const textoResposta = data.candidates[0].content.parts[0].text

    // Verifica se a resposta contém um plano montado
    let novoPlano = null
    let textoExibicao = textoResposta

    if (textoResposta.includes('---PLANO_JSON---')) {
      const partes = textoResposta.split('---PLANO_JSON---')
      textoExibicao = partes[0].trim()
      const jsonParte = partes[1].split('---FIM_PLANO_JSON---')[0].trim()
      try {
        novoPlano = JSON.parse(jsonParte)
      } catch (e) {
        console.error('Erro ao processar JSON retornado:', e)
      }
    }

    return { texto: textoExibicao, novoPlano }
  } catch (error) {
    console.error('Erro no Chat IA:', error)
    throw error
  }
}
