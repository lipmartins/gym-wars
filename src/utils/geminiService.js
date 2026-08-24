import { GoogleGenerativeAI } from '@google/generative-ai'

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''
const genAI = new GoogleGenerativeAI(API_KEY)

export async function enviarMensagemChatIA(historicoMensagens, usuarioDados) {
  if (!API_KEY) {
    throw new Error('Chave VITE_GEMINI_API_KEY não configurada no ambiente.')
  }

  // Configuração nativa que FORÇA o Gemini a retornar APENAS JSON puro
  const model = genAI.getGenerativeModel({ 
    model: 'gemini-1.5-flash',
    generationConfig: {
      responseMimeType: 'application/json'
    }
  })

  const promptSistema = `
Você é o Mestre da IA, personal trainer e nutricionista.
Atleta: ${usuarioDados?.nome || 'Atleta'} | Objetivo: ${usuarioDados?.objetivo || 'Hipertrofia'}

ESQUEMA OBRIGATÓRIO DE RESPOSTA (Retorne APENAS o JSON):
{
  "texto": "Sua mensagem curta de confirmação aqui (máximo 2 frases).",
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

REGRAS:
1. Se o usuário solicitar treino ou alteração na rotina, monte a estrutura no campo "treinoMensal" com as chaves "seg", "ter", "qua", "qui", "sex", "sab", "dom".
2. No campo "texto", diga apenas que o treino foi atualizado. NÃO liste os exercícios em texto.
3. Se for apenas conversa formal sem alteração de treino, defina "novoPlano": null.
`

  // Pega apenas as últimas mensagens para não poluir o prompt
  const ultimasMensagens = historicoMensagens.slice(-4)
  const conversacao = ultimasMensagens.map(m => `${m.sender === 'user' ? 'Usuário' : 'Mestre'}: ${m.text}`).join('\n')
  
  const promptFinal = `${promptSistema}\n\nConversa Recente:\n${conversacao}\n\nMestre:`

  try {
    const result = await model.generateContent(promptFinal)
    const responseText = result.response.text()

    // Como o responseMimeType está ativo, o retorno já é garantido como JSON
    const jsonParsed = JSON.parse(responseText)

    return {
      texto: jsonParsed.texto || 'Treino atualizado com sucesso!',
      novoPlano: jsonParsed.novoPlano || null
    }
  } catch (e) {
    console.error('Erro no geminiService:', e)
    return {
      texto: 'Tive um pequeno problema ao estruturar seu treino. Pode tentar novamente?',
      novoPlano: null
    }
  }
}
