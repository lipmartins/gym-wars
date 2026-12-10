const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || ''

import { nomeExibicao } from './firestoreHelpers'

// ---------------------------------------------------------------------------
// AL-10 — ENDURECIMENTO DO USO DA IA (lado cliente), 10 dez 2026.
//
// A chave do Gemini continua embutida no bundle (VITE_GEMINI_API_KEY) e
// qualquer um pode extraí-la do JS do site — a correção DEFINITIVA é
// mover a chamada para o backend (Cloud Function), o que precisa do
// plano Blaze (fora do escopo desta rodada). Enquanto isso, este
// arquivo aplica três paliativos no cliente:
//
//  (1) Throttle + limite diário por usuário — intervalo mínimo de 5 s
//      entre chamadas e no máximo 20 chamadas/dia por navegador.
//      ATENÇÃO: limite de cliente é PALIATIVO e BURLÁVEL (basta limpar
//      o localStorage ou chamar a API do Google direto com a chave
//      extraída). Ele só freia o uso casual/abusivo dentro do app e
//      protege a cota de estouros acidentais — não é controle de acesso.
//  (2) Teto de histórico — no máximo as últimas 10 mensagens vão para
//      a API (antes, o histórico INTEIRO era reenviado a cada chamada,
//      inflando o custo por token a cada envio).
//  (3) Validação do novoPlano — a resposta só é aplicada se o JSON
//      parsear E tiver a forma esperada (tipo válido, treino/dieta com
//      estrutura válida, tamanho limitado). Plano inválido é descartado
//      e só o texto da resposta é exibido.
//
// PENDENTE (ação de console, fora deste escopo): restringir a chave no
// Google Cloud a somente a Generative Language API + referenciador HTTP
// https://gym-wars-np98.vercel.app/*.
// ---------------------------------------------------------------------------

// Intervalo mínimo entre duas chamadas à IA (throttle).
const INTERVALO_MINIMO_MS = 5000
// Máximo de chamadas à IA por dia, por navegador (paliativo — ver acima).
const LIMITE_DIARIO_CHAMADAS = 20
// Máximo de mensagens do histórico enviadas por chamada.
const MAX_HISTORICO_MENSAGENS = 10
// Tamanho máximo de cada mensagem enviada (evita colar um texto gigante).
const MAX_CARACTERES_POR_MENSAGEM = 2000
// Tamanho máximo do plano (treino/dieta) aceito da IA, em bytes.
const MAX_TAMANHO_PLANO_BYTES = 100 * 1024

const CHAVE_LIMITE_DIARIO = 'gymwars_ia_limite_diario'

// Última chamada feita (throttle é por aba/navegador, compartilhado
// pelas duas telas que usam este serviço).
let ultimaChamadaEm = 0

// Data local de hoje (AAAA-MM-DD) — a chave do limite diário.
function dataHoje() {
  const agora = new Date()
  const mes = String(agora.getMonth() + 1).padStart(2, '0')
  const dia = String(agora.getDate()).padStart(2, '0')
  return `${agora.getFullYear()}-${mes}-${dia}`
}

// Lê o contador diário do localStorage. Falha aberta (retorna 0) se o
// armazenamento estiver indisponível — o limite é paliativo, não pode
// travar o app.
function lerUsoDiario() {
  try {
    const raw = localStorage.getItem(CHAVE_LIMITE_DIARIO)
    if (!raw) return { data: dataHoje(), usos: 0 }
    const parsed = JSON.parse(raw)
    if (parsed?.data !== dataHoje() || typeof parsed.usos !== 'number') {
      return { data: dataHoje(), usos: 0 }
    }
    return parsed
  } catch {
    return { data: dataHoje(), usos: 0 }
  }
}

function registrarUsoDiario(usos) {
  try {
    localStorage.setItem(CHAVE_LIMITE_DIARIO, JSON.stringify({ data: dataHoje(), usos }))
  } catch {
    // localStorage indisponível/cheio: o limite diário não é aplicado
    // neste navegador (paliativo — ver comentário no topo).
  }
}

// Valida a forma do plano devolvido pela IA antes de aplicá-lo ao
// perfil. O modelo pode ser induzido (prompt injection) a devolver
// qualquer coisa — só passa o que tem a estrutura exata esperada.
// Devolve o plano sanitizado (só os campos válidos) ou null.
function validarNovoPlano(plano) {
  if (!plano || typeof plano !== 'object' || Array.isArray(plano)) return null

  // Teto de tamanho do plano inteiro (evita inflar o documento do
  // usuário com um plano gigante vindo do modelo).
  try {
    if (JSON.stringify(plano).length > MAX_TAMANHO_PLANO_BYTES) return null
  } catch {
    return null
  }

  const TIPOS_VALIDOS = ['treino', 'dieta', 'ambos']
  if (!TIPOS_VALIDOS.includes(plano.tipo)) return null

  const DIAS_SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom']
  const CHAVES_PLANO_ALIMENTAR = ['cafeDaManha', 'almoco', 'lanche', 'jantar', 'ceia', 'dicaEspecial']

  // Treino: objeto com os 7 dias; cada dia é uma lista de até 20 itens,
  // cada item string ou objeto simples (ex.: { nome, series, repeticoes }).
  const validarTreino = (treino) => {
    if (!treino || typeof treino !== 'object' || Array.isArray(treino)) return null
    const valido = {}
    for (const dia of DIAS_SEMANA) {
      const lista = treino[dia]
      if (!Array.isArray(lista)) return null
      if (lista.length > 20) return null
      for (const item of lista) {
        if (typeof item === 'string') {
          if (item.length > 1000) return null
        } else if (item && typeof item === 'object' && !Array.isArray(item)) {
          try {
            if (JSON.stringify(item).length > 1000) return null
          } catch {
            return null
          }
          for (const valor of Object.values(item)) {
            if (valor !== null && valor !== undefined && typeof valor !== 'string' && typeof valor !== 'number' && typeof valor !== 'boolean') return null
          }
        } else {
          return null
        }
      }
      valido[dia] = lista
    }
    return valido
  }

  // Dieta: objeto com as chaves canônicas; cada valor é texto (ou lista
  // de textos) com no máximo 2000 caracteres.
  const validarDieta = (dieta) => {
    if (!dieta || typeof dieta !== 'object' || Array.isArray(dieta)) return null
    const valido = {}
    let algumaChave = false
    for (const chave of CHAVES_PLANO_ALIMENTAR) {
      const valor = dieta[chave]
      if (valor === undefined || valor === null) continue
      let texto = ''
      if (typeof valor === 'string') texto = valor
      else if (Array.isArray(valor) && valor.every((v) => typeof v === 'string')) texto = valor.join('\n')
      else return null
      if (texto.length > 2000) return null
      if (texto.trim()) {
        valido[chave] = texto
        algumaChave = true
      }
    }
    // Dieta sem nenhuma refeição reconhecida não é plano válido.
    if (!algumaChave) return null
    return valido
  }

  const treinoValido = plano.treinoMensal !== undefined ? validarTreino(plano.treinoMensal) : null
  const dietaValida = plano.planoAlimentar !== undefined ? validarDieta(plano.planoAlimentar) : null

  // O tipo exige a parte correspondente válida; se uma parte veio
  // inválida, o plano inteiro é descartado (nunca aplicar metade de um
  // plano que o modelo devolveu fora do formato).
  if (plano.tipo === 'treino' && !treinoValido) return null
  if (plano.tipo === 'dieta' && !dietaValida) return null
  if (plano.tipo === 'ambos' && (!treinoValido || !dietaValida)) return null

  const sanitizado = { tipo: plano.tipo }
  if (treinoValido) sanitizado.treinoMensal = treinoValido
  if (dietaValida) sanitizado.planoAlimentar = dietaValida
  return sanitizado
}


/**
 * Envia mensagem para a API do Gemini e retorna a resposta formatada juntamente com novo plano se solicitado.
 * @param {Array<{role: string, text: string}>} historicoMensagens 
 * @param {Object} usuarioDados 
 * @returns {Promise<{texto: string, novoPlano: Object|null}>}
 */
export async function enviarMensagemChatIA(historicoMensagens = [], usuarioDados = {}) {
  if (!API_KEY) {
    return {
      texto: '⚠️ Chave de API da IA não foi configurada no ambiente.',
      novoPlano: null
    }
  }

  // AL-10 (1) Throttle: intervalo mínimo de 5 s entre chamadas. Evita
  // rajadas (clique duplo, Enter repetido, script) e protege a cota.
  const agora = Date.now()
  if (agora - ultimaChamadaEm < INTERVALO_MINIMO_MS) {
    return {
      texto: '⏳ Calma, Mestre! Aguarde alguns segundos antes de enviar outra mensagem.',
      novoPlano: null
    }
  }

  // AL-10 (1) Limite diário por usuário no cliente (20 chamadas/dia).
  // Paliativo e burlável — ver o comentário no topo deste arquivo.
  const usoDiario = lerUsoDiario()
  if (usoDiario.usos >= LIMITE_DIARIO_CHAMADAS) {
    return {
      texto: '⚠️ Você atingiu o limite diário de mensagens da IA (20 por dia). Volte amanhã!',
      novoPlano: null
    }
  }
  ultimaChamadaEm = agora
  registrarUsoDiario(usoDiario.usos + 1)

  const promptSistema = `
Você é o Mestre da IA, personal trainer e nutricionista de alta performance.
Atleta: ${nomeExibicao(usuarioDados)} | Objetivo: ${usuarioDados?.objetivo || 'Hipertrofia'}

RESPONDA SEMPRE COM JSON PURO, SEM TEXTO FORA DO JSON, NESTE FORMATO:
{
  "texto": "resposta em texto para o atleta",
  "novoPlano": null
}
- "texto": a resposta em texto para o atleta.
- "novoPlano": null para perguntas gerais; ou um objeto quando o usuário pedir para gerar/ajustar treino ou dieta:
  {
    "tipo": "treino" | "dieta" | "ambos",
    "treinoMensal": { "seg": [...], "ter": [...], "qua": [...], "qui": [...], "sex": [...], "sab": [...], "dom": [...] },
    "planoAlimentar": {
      "cafeDaManha": "texto do café da manhã",
      "almoco": "texto do almoço",
      "lanche": "texto do lanche da tarde",
      "jantar": "texto do jantar",
      "ceia": "texto da ceia",
      "dicaEspecial": "dica do nutricionista"
    }
  }
- Inclua "treinoMensal" quando o tipo for "treino" ou "ambos", e "planoAlimentar" quando o tipo for "dieta" ou "ambos".

REGRAS DE RESPOSTA (FORMATO JSON):
1. Se o usuário pedir para gerar/ajustar TREINO: preencha "tipo": "treino" e a chave "treinoMensal" com todos os dias da semana (seg, ter, qua, qui, sex, sab, dom).
2. Se o usuário pedir para gerar/ajustar DIETA/ALIMENTAÇÃO: preencha "tipo": "dieta" e a chave "planoAlimentar" usando EXATAMENTE estas chaves: "cafeDaManha", "almoco", "lanche", "jantar", "ceia" e "dicaEspecial" — nunca use "refeicao1", "refeicao2" etc.
3. Se pedir ambos: preencha "tipo": "ambos" e envie ambas as chaves.
4. Para perguntas gerais, dúvidas ou conversas simples, defina "novoPlano": null.
`

  // Mapeia histórico mantendo o formato aceito pela API do Gemini.
  // As telas enviam mensagens como { sender: 'user' | 'ia', text }.
  //
  // AL-10 (2) Teto de histórico: no máximo as últimas 10 mensagens vão
  // para a API. Antes, o histórico INTEIRO era reenviado a cada chamada
  // — o custo por token crescia a cada envio e um histórico longo
  // podia estourar o limite de contexto do modelo. Cada mensagem também
  // é cortada em 2000 caracteres.
  const historicoRecente = historicoMensagens.slice(-MAX_HISTORICO_MENSAGENS)
  const contents = [
    {
      role: 'user',
      parts: [{ text: promptSistema }]
    },
    ...historicoRecente.map((msg) => {
      const papel = msg.role || (msg.sender === 'ia' ? 'model' : 'user')
      const texto = String(msg.text || msg.content || '').slice(0, MAX_CARACTERES_POR_MENSAGEM)
      return {
        role: papel === 'model' || papel === 'assistant' ? 'model' : 'user',
        parts: [{ text: texto }]
      }
    })
  ]

  // Modelo atualizado para gemini-3.5-flash-lite (o gemini-2.5-flash deixou de estar disponível para chaves/projetos novos — a API retorna 404)
  const URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`

  try {
    const response = await fetch(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': API_KEY
      },
      body: JSON.stringify({
        contents,
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.7
        }
      })
    })

    if (!response.ok) {
      // O corpo do erro pode não ser JSON (p. ex. erro de rede/proxy) —
      // se response.json() lançar, o erro original seria mascarado.
      let detalhe = ''
      try {
        const errorData = await response.json()
        detalhe = errorData.error?.message || ''
      } catch {
        try { detalhe = await response.text() } catch { detalhe = '' }
      }
      throw new Error(detalhe || `Status HTTP: ${response.status}`)
    }

    const data = await response.json()
    const candidate = data.candidates?.[0] || null
    const rawText = candidate?.content?.parts?.[0]?.text || ''

    if (rawText) {
      // Remove cercas de markdown (```json ... ```) caso o modelo as inclua
      const jsonLimpo = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
      let parsed = null
      try {
        parsed = JSON.parse(jsonLimpo)
      } catch {
        // Fallback: o modelo às vezes envolve o JSON em texto — extrai o
        // maior trecho entre a primeira "{" e a última "}" e tenta de novo.
        const inicio = jsonLimpo.indexOf('{')
        const fim = jsonLimpo.lastIndexOf('}')
        if (inicio >= 0 && fim > inicio) {
          try { parsed = JSON.parse(jsonLimpo.slice(inicio, fim + 1)) } catch { parsed = null }
        }
      }
      if (parsed) {
        // AL-10 (3) Validação do plano ANTES de devolver: só aplica se o
        // JSON parsear E tiver a forma esperada (validarNovoPlano devolve
        // null se o tipo for inválido, faltar a parte exigida ou algum
        // campo estiver fora do formato/tamanho). O texto da resposta
        // continua sendo exibido mesmo com o plano descartado.
        return {
          texto: parsed.texto || 'Solicitação processada com sucesso!',
          novoPlano: validarNovoPlano(parsed.novoPlano)
        }
      }
      // O modelo respondeu texto válido, mas não no formato JSON esperado:
      // mostra o texto em vez de descartar a resposta.
      return { texto: rawText, novoPlano: null }
    }

    // Sem texto na resposta: pode ser bloqueio por segurança ou fim
    // anômalo — informa o motivo em vez do erro genérico.
    const bloqueio = data.promptFeedback?.blockReason || candidate?.finishReason
    if (bloqueio && bloqueio !== 'STOP') {
      return {
        texto: '⚠️ A IA não pôde responder a esse pedido (conteúdo bloqueado). Tente reformular a pergunta.',
        novoPlano: null
      }
    }

    return {
      texto: 'Não foi possível interpretar a resposta da IA.',
      novoPlano: null
    }
  } catch (error) {
    console.error('Erro ao comunicar com a API do Gemini:', error)
    return {
      texto: '⚠️ Não consegui processar o pedido. Tente novamente em instantes.',
      novoPlano: null
    }
  }
}
