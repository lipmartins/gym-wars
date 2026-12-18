import { nomeExibicao } from './firestoreHelpers'
import { calcularProgressoRPG } from './rpg'
import { auth } from '../firebase'

// ---------------------------------------------------------------------------
// AL-10 — ENDURECIMENTO DO USO DA IA (lado cliente), 10 dez 2026.
//
// A chave do Gemini NÃO vai mais no bundle: desde 11 dez 2026 a
// chamada passa pelo proxy /api/gemini (função da Vercel), que exige
// login, valida o conteúdo e aplica rate limit no servidor. Este
// arquivo mantém três cuidados no cliente:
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
// A chave antiga já foi pública no bundle — o ideal é rotacioná-la no
// Google Cloud e atualizar a variável do servidor na Vercel.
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

// Orientação por objetivo principal (17 dez 2026, pedido de Filipe): a
// montagem de treino e o plano alimentar da IA devem se basear no
// objetivo atual do atleta — o mesmo campo que ele troca no Perfil
// (documento privado, via usuarioDados). O prompt é montado a cada
// chamada com o usuarioDados mais recente, então trocar o objetivo já
// vale na próxima montagem, sem cache do objetivo antigo.
// Valores = os mesmos do cadastro/Perfil (AuthScreen/PerfilScreen).
const ORIENTACAO_POR_OBJETIVO = {
  'Emagrecer': 'TREINO: priorize gasto calórico — circuitos, séries com pouco descanso, cardio ao fim ou em dias alternados, preserve massa muscular com exercícios compostos. ALIMENTAÇÃO: déficit calórico moderado, proteína alta para preservar músculo, volume de vegetais e fibras, corte açúcar e ultraprocessados. Sem dietas extremas nem promessa de perda em prazo.',
  'Ganhar massa': 'TREINO: hipertrofia — progressão de carga semana a semana, volume alto por grupo muscular, séries perto da falha com técnica, descanso suficiente entre séries e dias de recuperação. ALIMENTAÇÃO: superávit calórico moderado, proteína alta distribuída no dia, carboidrato suficiente para treinar pesado, refeição pós-treino reforçada.',
  'Definição': 'TREINO: manter carga e massa muscular enquanto reduz gordura — compostos pesados, volume moderado-alto, cardio moderado sem exagero. ALIMENTAÇÃO: déficit leve, proteína bem alta, carboidrato concentrado ao redor do treino, controle de beliscos e álcool.',
  'Força': 'TREINO: força máxima — exercícios compostos (agachamento, terra, supino, desenvolvimento, barra), cargas altas com poucas repetições, descanso longo entre séries, progressão planejada e técnica acima de tudo. ALIMENTAÇÃO: calorias suficientes para sustentar treino pesado, proteína alta, carboidrato antes do treino.',
  'Saúde': 'TREINO: condicionamento geral e constância — corpo todo, mobilidade, cardio moderado, intensidade sustentável sem dor. ALIMENTAÇÃO: equilíbrio, comida de verdade, variedade, hidratação e sono; nada de restrição extrema.',
}

function orientacaoDoObjetivo(objetivo) {
  return ORIENTACAO_POR_OBJETIVO[objetivo] || ORIENTACAO_POR_OBJETIVO['Saúde']
}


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

  const TIPOS_VALIDOS = ['treino', 'dieta', 'ambos', 'missao']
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

  // Missão semanal da IA: só título + descrição curtos. O XP é fixo
  // no app (utils/missaoSemanalIA.js), nunca vem do modelo.
  if (plano.tipo === 'missao') {
    const m = plano.missao
    if (!m || typeof m !== 'object' || Array.isArray(m)) return null
    const titulo = typeof m.titulo === 'string' ? m.titulo.trim().slice(0, 80) : ''
    const descricao = typeof m.descricao === 'string' ? m.descricao.trim().slice(0, 300) : ''
    if (!titulo || !descricao) return null
    return { tipo: 'missao', missao: { titulo, descricao } }
  }

  const sanitizado = { tipo: plano.tipo }
  if (treinoValido) sanitizado.treinoMensal = treinoValido
  if (dietaValida) sanitizado.planoAlimentar = dietaValida
  return sanitizado
}



// Contexto de progresso do PRÓPRIO atleta para o prompt (14 dez 2026):
// só campos que o cliente já tem em usuarioDados (público + privado do
// dono mesclados pelo AuthContext) — nenhuma leitura nova. Dado que
// não existe é omitido; a IA é instruída a não inventar números.
function contextoProgresso(usuarioDados) {
  if (!usuarioDados) return ''
  const linhas = []
  const xp = Number(usuarioDados.xp)
  if (Number.isFinite(xp) && xp >= 0) {
    linhas.push(`- Nível ${calcularProgressoRPG(xp).nivel} (${xp} XP no total)`)
  }
  const streak = Number(usuarioDados.streak)
  if (Number.isFinite(streak) && streak > 0) {
    linhas.push(`- Sequência atual: ${streak} dia(s) seguidos de check-in`)
  }
  if (typeof usuarioDados.dataUltimoCheckin === 'string' && usuarioDados.dataUltimoCheckin) {
    linhas.push(`- Último check-in: ${usuarioDados.dataUltimoCheckin}`)
  }
  const hist = usuarioDados.historicoDias
  if (hist && typeof hist === 'object') {
    let treinos7d = 0
    for (let i = 0; i < 7; i++) {
      const d = new Date(); d.setDate(d.getDate() - i)
      const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      if (String(hist[chave] || '').includes('treinou')) treinos7d += 1
    }
    linhas.push(`- Treinos nos últimos 7 dias: ${treinos7d}`)
  }
  const pesos = Array.isArray(usuarioDados.historicoPeso) ? usuarioDados.historicoPeso : []
  const ultimoPeso = [...pesos].filter((i) => i && Number(i.peso) > 0).sort((a, b) => String(a.data).localeCompare(String(b.data))).pop()
  if (ultimoPeso) linhas.push(`- Peso mais recente registrado: ${ultimoPeso.peso} kg (${ultimoPeso.data})`)
  if (!linhas.length) return ''
  return `\nProgresso atual do atleta (use nos conselhos, sem inventar números além destes):\n${linhas.join('\n')}\n`
}

/**
 * Envia mensagem para a API do Gemini e retorna a resposta formatada juntamente com novo plano se solicitado.
 * @param {Array<{role: string, text: string}>} historicoMensagens 
 * @param {Object} usuarioDados 
 * @returns {Promise<{texto: string, novoPlano: Object|null}>}
 */
export async function enviarMensagemChatIA(historicoMensagens = [], usuarioDados = {}) {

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
  // O contador diário só é registrado em caso de SUCESSO (mais abaixo):
  // erro do servidor/rede não consome a cota do atleta.

  const promptSistema = `
Você é o Mestre da IA, personal trainer e nutricionista de alta performance.
Atleta: ${nomeExibicao(usuarioDados)} | Objetivo principal: ${usuarioDados?.objetivo || 'Saúde'}
ORIENTAÇÃO PELO OBJETIVO (vale para treino, plano alimentar, ajustes e missão — baseie as recomendações nisto, sem prometer resultado e sem substituir profissional de saúde/educação física):
${orientacaoDoObjetivo(usuarioDados?.objetivo)}
${contextoProgresso(usuarioDados)}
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
5. Se o usuário pedir uma MISSÃO DA SEMANA: preencha "tipo": "missao" e "missao": { "titulo": "título curto", "descricao": "o que fazer na semana, em 1-2 frases" }, personalizada pelo progresso e objetivo dele. Não mencione valor de XP (o app define).
6. SEJA ENXUTO para a resposta nunca ser cortada: "texto" com no máximo 3 frases; cada dia do treino com no máximo 6 exercícios, só "Nome — séries x repetições" (sem explicações por exercício); dieta com frases curtas por refeição.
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

  try {
    // Proxy no servidor (/api/gemini): a chave do Gemini fica só na
    // Vercel. O ID Token prova o login; sem ele o proxy recusa.
    const idToken = await auth.currentUser?.getIdToken()
    if (!idToken) {
      return { texto: '⚠️ Você precisa estar logado para usar a IA.', novoPlano: null }
    }
    const response = await fetch('/api/gemini', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({ contents })
    })

    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      // Mensagem específica do servidor (limite diário, IA
      // sobrecarregada, sessão expirada...) — nunca mais o genérico
      // para tudo. `erro: true` faz a tela mostrar "Tentar de novo".
      ultimaChamadaEm = 0
      return {
        texto: `⚠️ ${data.erro || 'A IA não respondeu agora. Tente novamente em instantes.'}`,
        novoPlano: null,
        erro: true,
        codigo: data.codigo || `http_${response.status}`,
      }
    }
    registrarUsoDiario(lerUsoDiario().usos + 1)

    const rawText = data.texto || ''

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
    const bloqueio = data.bloqueio
    if (bloqueio && bloqueio !== 'STOP') {
      return {
        texto: '⚠️ A IA não pôde responder a esse pedido (conteúdo bloqueado). Tente reformular a pergunta.',
        novoPlano: null
      }
    }

    ultimaChamadaEm = 0
    return {
      texto: '⚠️ A IA devolveu uma resposta vazia. Toque em "Tentar de novo" ou reformule o pedido.',
      novoPlano: null,
      erro: true,
      codigo: 'resposta_vazia',
    }
  } catch (error) {
    // Só chega aqui falha de rede/timeout do fetch ou do getIdToken —
    // status HTTP do servidor é tratado acima com mensagem própria.
    console.error('Erro ao comunicar com a API do Gemini:', error)
    ultimaChamadaEm = 0
    return {
      texto: '⚠️ Sem conexão com a IA agora. Verifique sua internet e toque em "Tentar de novo".',
      novoPlano: null,
      erro: true,
      codigo: 'rede',
    }
  }
}
