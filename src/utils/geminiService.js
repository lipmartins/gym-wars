import { GoogleGenerativeAI } from '@google/generative-ai'

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''
const genAI = new GoogleGenerativeAI(API_KEY)

export async function enviarMensagemChatIA(historicoMensagens, usuarioDados) {
  if (!API_KEY) {
    throw new Error('Chave VITE_GEMINI_API_KEY não configurada no ambiente.')
  }

  // Modelo atualizado e otimizado para respostas JSON rápidas
  const model = genAI.getGenerativeModel({ 
    model: 'gemini-1.5-flash',
    generationConfig: { responseMimeType: 'application/json' }
  })

  const promptSistema = `
Você é o Mestre da IA, personal trainer e nutricionista especialista em alta performance.

Dados do usuário:
- Nome: ${usuarioDados?.nome || 'Atleta'}
- Objetivo: ${usuarioDados?.objetivo || 'Hipertrofia'}
- Treino Atual: ${JSON.stringify(usuarioDados?.treinoMensal || {})}
- Dieta Atual: ${JSON.stringify(usuarioDados?.planoAlimentar || {})}

REGRAS RÍGIDAS DE RESPOSTA:
1. Responda SEMPRE em formato JSON estrito.
2. No campo "texto", inclua APENAS uma resposta curta, motivadora e direta para o usuário (máximo 2 frases). NÃO liste treinos ou refeições no texto conversacional.
3. Se o usuário pedir para criar, modificar ou ajustar o treino ou a dieta, preencha o objeto "novoPlano". Se for apenas uma dúvida geral sem mudança de plano, defina "novoPlano": null.

FORMATO OBRIGATÓRIO DO JSON:
{
  "texto": "Com certeza! Ajustei sua rotina de treino focando nos seus objetivos.",
  "novoPlano": {
    "gerarPlano": true,
    "tipo": "treino", 
    "treinoMensal": {
      "seg": ["Supino Reto (4x10)", "Desenvolvimento Carenagem (3x12)"],
      "ter": ["Puxada Frontal (4x10)", "Rosca Directa (3x12)"],
      "qua": ["Agachamento Livre (4x10)", "Leg Press (3x12)"],
      "qui": ["Elevação Lateral (4x12)", "Tríceps Pulley (3x12)"],
      "sex": ["Stiff (4x10)", "Cadeira Extensora (3x12)"],
      "sab": [],
      "dom": []
    },
    "planoAlimentar": {
      "cafeDaManha": "3 ovos mexidos + 2 fatias de pão integral",
      "almoco": "150g frango + 150g arroz + salada",
      "lanche": "Whey Protein + 1 banana",
      "jantar": "150g patinho moído + 150g batata doce",
      "dicaEspecial": "Beba pelo menos 3L de água por dia."
    }
  }
}

Valores permitidos para "tipo": "treino" | "dieta" | "ambos".
  `

  const conversacao = historicoMensagens.map(m => `${m.sender === 'user' ? 'Usuário' : 'Mestre'}: ${m.text}`).join('\n')
  const promptFinal = `${promptSistema}\n\nHistórico da Conversa:\n${conversacao}\n\nMestre:`

  try {
    const result = await model.generateContent(promptFinal)
    const responseText = result.response.text()

    const jsonParsed = JSON.parse(responseText)

    let novoPlano = null
    if (jsonParsed.novoPlano && jsonParsed.novoPlano.gerarPlano) {
      novoPlano = jsonParsed.novoPlano
    }

    return {
      texto: jsonParsed.texto || 'Treino e planejamento atualizados com sucesso!',
      novoPlano: novoPlano
    }
  } catch (e) {
    console.error('Erro ao processar resposta da IA:', e)
    return {
      texto: 'Tive um pequeno problema ao estruturar seu treino. Pode tentar novamente?',
      novoPlano: null
    }
  }
}
