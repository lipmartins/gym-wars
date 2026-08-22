const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''

export async function enviarMensagemChatIA(historicoMensagens, usuarioDados) {
  if (!API_KEY) {
    throw new Error('Chave VITE_GEMINI_API_KEY não configurada no ambiente.')
  }

  const promptSistema = `
Você é o Mestre da IA, um assistente virtual especialista em personal training e nutrição esportiva.
Seu objetivo é conversar de forma amigável e motivadora com o usuário para entender a rotina, restrições e objetivos dele.

Dados do usuário atual:
- Nome: ${usuarioDados?.nome || 'Atleta'}
- Objetivo: ${usuarioDados?.objetivo || 'Ganho de massa / Saúde'}
- Nível: ${usuarioDados?.nivel || 'Iniciante'}

Regras de Resposta:
1. Responda em tom conversacional curto e direto (máximo 3 parágrafos).
2. Se o usuário estiver fornecendo informações suficientes para gerar um plano (ou pedindo explicitamente o treino/dieta), inclua no FINAL da sua resposta o bloco JSON com o novo plano.
3. Se você for gerar o plano, o formato do JSON DEVE ser estritamente no formato abaixo envelopado em \`\`\`json ... \`\`\`.

Formato do JSON:
\`\`\`json
{
  "gerarPlano": true,
  "treinoMensal": {
    "seg": ["Exercício 1", "Exercício 2"],
    "ter": ["Exercício 1", "Exercício 2"],
    "qua": ["Exercício 1", "Exercício 2"],
    "qui": ["Exercício 1", "Exercício 2"],
    "sex": ["Exercício 1", "Exercício 2"],
    "sab": [],
    "dom": []
  },
  "planoAlimentar": {
    "cafeDaManha": "Descrição das opções",
    "almoco": "Descrição das opções",
    "lanche": "Descrição das opções",
    "jantar": "Descrição das opções",
    "dicaEspecial": "Uma dica chave para o objetivo dele"
  }
}
\`\`\`
  `

  const conversacao = historicoMensagens.map(m => `${m.sender === 'user' ? 'Usuário' : 'Mestre'}: ${m.text}`).join('\n')
  const promptFinal = `${promptSistema}\n\nHistórico da Conversa:\n${conversacao}\n\nMestre:`

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptFinal }] }]
      })
    }
  )

  if (!response.ok) {
    throw new Error('Falha ao comunicar com a API do Gemini.')
  }

  const data = await response.json()
  const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text || ''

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
