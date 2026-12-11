// Itens Exclusivos de Sábado — módulo PURO (sem Firebase), para a
// geração ser testável em Node e reusada pela loja.
//
// Ideia do Filipe (11 dez 2026): todo sábado aparecem na loja 2 itens
// exclusivos NOVOS de cada categoria (banner, tema, emote, moldura,
// cor-nick, titulo = 12 itens), só durante o sábado. Quem compra fica
// com o item para sempre; no domingo eles somem da loja e no sábado
// seguinte são itens novos. (Nasceu como domingo; o Filipe trocou
// para sábado no mesmo dia — muita gente não treina domingo, e
// sábado junta treino de manhã com tempo livre de celular.) Preço premium, acima dos tradicionais.
//
// ID determinístico: sab_<AAAAMMDD do sábado>_<tipo>_<1|2>
// (ex.: sab_20261212_tema_1). A geração é determinística a partir da
// data: todo mundo vê os mesmos itens no mesmo sábado, e
// buscarItemSabado(id) reconstrói o item de qualquer sábado passado
// a partir do ID — é assim que o item comprado continua renderizando
// no perfil/ranking/chat para sempre, sem precisar guardar o item no
// banco. As regras do Firestore aceitam a compra só no sábado atual
// (America/Sao_Paulo, relógio do servidor) e pelo preço do tipo.
//
// Os itens são gerados por combinação (paletas de cores × nomes ×
// símbolos), sem arquivos de imagem novos: banner é degradê + símbolo,
// tema/moldura/cor-nick são cores, título é texto, emote é emoji.

export const TIPOS_SABADO = ['banner', 'tema', 'emote', 'moldura', 'cor-nick', 'titulo']

// Preço premium por tipo (acima dos tradicionais da mesma categoria).
// MANTER SINCRONIZADO com compraSabadoValida() em firestore.rules.
export const PRECOS_SABADO = {
  titulo: 600,
  'cor-nick': 600,
  moldura: 700,
  tema: 700,
  banner: 900,
  emote: 300,
}

const REGEX_ID_SABADO = /^sab_(\d{4})(\d{2})(\d{2})_(banner|tema|emote|moldura|cor-nick|titulo)_([12])$/

/**
 * O id tem o formato de um item de sábado?
 * @param {unknown} id
 * @returns {boolean}
 */
export function ehItemSabado(id) {
  return typeof id === 'string' && REGEX_ID_SABADO.test(id)
}

// Paletas de cores dos itens de sábado: nome + cor principal (destaque),
// cor escura (base do degradê do banner) e cor clara (ponta do degradê).
// 28 paletas combinadas com os nomes de cada tipo dão meses de sábados
// sem repetir a mesma combinação.
const PALETAS = [
  { nome: 'Aurora', cor: '#f59e0b', escura: '#451a03', clara: '#fde68a' },
  { nome: 'Crepúsculo', cor: '#f97316', escura: '#431407', clara: '#fdba74' },
  { nome: 'Meia-Noite', cor: '#6366f1', escura: '#1e1b4b', clara: '#a5b4fc' },
  { nome: 'Esmeralda', cor: '#10b981', escura: '#022c22', clara: '#6ee7b7' },
  { nome: 'Rubi', cor: '#e11d48', escura: '#4c0519', clara: '#fda4af' },
  { nome: 'Safira', cor: '#2563eb', escura: '#172554', clara: '#93c5fd' },
  { nome: 'Ametista', cor: '#9333ea', escura: '#3b0764', clara: '#d8b4fe' },
  { nome: 'Ouro Velho', cor: '#ca8a04', escura: '#422006', clara: '#fde047' },
  { nome: 'Turquesa', cor: '#14b8a6', escura: '#042f2e', clara: '#5eead4' },
  { nome: 'Coral', cor: '#fb7185', escura: '#4c0519', clara: '#fecdd3' },
  { nome: 'Gelo', cor: '#38bdf8', escura: '#082f49', clara: '#bae6fd' },
  { nome: 'Vulcão', cor: '#dc2626', escura: '#450a0a', clara: '#fca5a5' },
  { nome: 'Floresta', cor: '#16a34a', escura: '#052e16', clara: '#86efac' },
  { nome: 'Deserto', cor: '#d97706', escura: '#451a03', clara: '#fcd34d' },
  { nome: 'Neblina', cor: '#94a3b8', escura: '#0f172a', clara: '#e2e8f0' },
  { nome: 'Magenta', cor: '#d946ef', escura: '#4a044e', clara: '#f0abfc' },
  { nome: 'Lima', cor: '#84cc16', escura: '#1a2e05', clara: '#bef264' },
  { nome: 'Céu de Sábado', cor: '#0ea5e9', escura: '#0c2d48', clara: '#7dd3fc' },
  { nome: 'Pôr do Sol', cor: '#ea580c', escura: '#431407', clara: '#fed7aa' },
  { nome: 'Lua Cheia', cor: '#cbd5e1', escura: '#1e293b', clara: '#f8fafc' },
  { nome: 'Tempestade', cor: '#64748b', escura: '#020617', clara: '#cbd5e1' },
  { nome: 'Jade', cor: '#059669', escura: '#022c22', clara: '#a7f3d0' },
  { nome: 'Bronze Real', cor: '#b45309', escura: '#451a03', clara: '#fbbf24' },
  { nome: 'Violeta', cor: '#7c3aed', escura: '#2e1065', clara: '#c4b5fd' },
  { nome: 'Rosa Amanhecer', cor: '#f472b6', escura: '#500724', clara: '#fbcfe8' },
  { nome: 'Azul Profundo', cor: '#1d4ed8', escura: '#172554', clara: '#60a5fa' },
  { nome: 'Verde Neon', cor: '#22c55e', escura: '#052e16', clara: '#4ade80' },
  { nome: 'Carmesim', cor: '#be123c', escura: '#4c0519', clara: '#fb7185' },
]

// Títulos: prefixo + complemento (20 × 20 = 400 combinações).
const TITULO_PREFIXOS = [
  'Guardião', 'Lenda', 'Mestre', 'Campeão', 'Espírito', 'Rei', 'Rainha',
  'Caçador', 'Forjador', 'Sentinela', 'Herói', 'Sombra', 'Punho',
  'Coração', 'Alma', 'Fúria', 'Brilho', 'Filho', 'Filha', 'Voz',
]
const TITULO_COMPLEMENTOS = [
  'do Amanhecer', 'da Aurora', 'do Sábado', 'do Fim de Semana',
  'da Garra', 'do Ferro', 'da Disciplina', 'do Foco',
  'da Constância', 'do Treino', 'da Arena', 'do Olimpo',
  'da Madrugada', 'do Horizonte', 'da Vitória', 'do Esforço',
  'da Força', 'do Ritmo', 'da Persistência', 'do Novo Ciclo',
]
const TITULO_ICONES = [
  'fa-crown', 'fa-medal', 'fa-shield-halved', 'fa-dumbbell', 'fa-star',
  'fa-fire', 'fa-bolt', 'fa-gem', 'fa-trophy', 'fa-sun',
]

// Banners: nome composto + símbolo (emoji) sobre o degradê da paleta.
const BANNER_NOMES = [
  'Amanhecer', 'Horizonte', 'Arena', 'Olimpo', 'Muralha', 'Tempestade',
  'Aurora Boreal', 'Maré Alta', 'Montanha', 'Despertar', 'Império',
  'Fronteira', 'Cume', 'Abismo', 'Jardim de Ferro', 'Céu Aberto',
  'Terra Prometida', 'Vigia', 'Trono', 'Eclipse',
]
const BANNER_SIMBOLOS = ['☀️', '🌅', '🦁', '🐺', '🦅', '🐉', '⚔️', '🛡️', '🏔️', '🌊', '🔥', '❄️', '🌙', '⭐', '👑', '💎', '🦍', '🐂', '🌋', '🎯']
const BANNER_ICONES = ['fa-image', 'fa-sun', 'fa-mountain', 'fa-shield-halved', 'fa-crown', 'fa-star']

// Molduras: sufixo de nobreza sobre a cor da paleta.
const MOLDURA_SUFIXOS = [
  'Real', 'Imperial', 'Celestial', 'Eterna', 'Suprema', 'Lendária',
  'Sagrada', 'Ancestral', 'Brilhante', 'Majestosa',
]

// Emotes de sábado: emojis fora do catálogo fixo (para não repetir as
// figurinhas tradicionais), cada um com nome próprio. O conjunto é
// exportado porque o chat valida a figurinha recebida contra uma
// allowlist (ehEmoteValido em loja.js) — sem isso, a figurinha de
// sábado cairia no balão de texto comum.
const EMOTES_SABADO_LISTA = [
  { icone: '🦁', nome: 'Leão' },
  { icone: '🐺', nome: 'Lobo' },
  { icone: '🦅', nome: 'Águia' },
  { icone: '🐲', nome: 'Dragão' },
  { icone: '🦄', nome: 'Unicórnio' },
  { icone: '🐯', nome: 'Tigre' },
  { icone: '🦍', nome: 'Gorila' },
  { icone: '🐂', nome: 'Touro' },
  { icone: '🌋', nome: 'Vulcão' },
  { icone: '🌊', nome: 'Onda' },
  { icone: '❄️', nome: 'Gelo' },
  { icone: '🌈', nome: 'Arco-Íris' },
  { icone: '🍀', nome: 'Sorte' },
  { icone: '🎯', nome: 'Na Mosca' },
  { icone: '🥇', nome: 'Ouro' },
  { icone: '🛡️', nome: 'Escudo' },
  { icone: '⚔️', nome: 'Espadas' },
  { icone: '🪓', nome: 'Machado' },
  { icone: '🔱', nome: 'Tridente' },
  { icone: '💎', nome: 'Diamante' },
  { icone: '🌟', nome: 'Estrela' },
  { icone: '☀️', nome: 'Sol' },
  { icone: '🌙', nome: 'Lua' },
  { icone: '🪐', nome: 'Planeta' },
]
export const EMOTES_SABADO = new Set(EMOTES_SABADO_LISTA.map((e) => e.icone))

// --- Seed determinística (FNV-1a + mulberry32) ---
function hashSeed(texto) {
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i += 1) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function rngDaSeed(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Dois índices distintos de uma lista (os 2 itens do mesmo tipo no mesmo
// sábado nunca repetem a mesma paleta/nome/emoji).
function doisIndices(rng, tamanho) {
  const primeiro = Math.floor(rng() * tamanho)
  let segundo = Math.floor(rng() * (tamanho - 1))
  if (segundo >= primeiro) segundo += 1
  return [primeiro, segundo]
}

function formatarDataCurta(dataStr) {
  // 'AAAAMMDD' -> 'DD/MM'
  return `${dataStr.slice(6, 8)}/${dataStr.slice(4, 6)}`
}

function descricaoExclusiva(dataStr, frase) {
  return `${frase} Exclusivo do sábado ${formatarDataCurta(dataStr)} — só quem comprou naquele dia tem.`
}

// Gera os 2 itens de um tipo para o sábado `dataStr` ('AAAAMMDD').
function gerarDoTipo(dataStr, tipo) {
  const rng = rngDaSeed(hashSeed(`sab_${dataStr}_${tipo}`))
  const paletas = doisIndices(rng, PALETAS.length).map((i) => PALETAS[i])
  const preco = PRECOS_SABADO[tipo]

  const montar = (slot, campos) => ({
    id: `sab_${dataStr}_${tipo}_${slot}`,
    tipo,
    preco,
    exclusivoSabado: true,
    dataSabado: dataStr,
    ...campos,
  })

  if (tipo === 'titulo') {
    const prefixos = doisIndices(rng, TITULO_PREFIXOS.length).map((i) => TITULO_PREFIXOS[i])
    const complementos = doisIndices(rng, TITULO_COMPLEMENTOS.length).map((i) => TITULO_COMPLEMENTOS[i])
    const icones = doisIndices(rng, TITULO_ICONES.length).map((i) => TITULO_ICONES[i])
    return [1, 2].map((slot) => {
      const i = slot - 1
      const nome = `${prefixos[i]} ${complementos[i]}`
      return montar(slot, {
        nome,
        descricao: descricaoExclusiva(dataStr, `Título de quem não pulou o sábado.`),
        icone: icones[i],
        cor: paletas[i].cor,
      })
    })
  }

  if (tipo === 'banner') {
    const nomes = doisIndices(rng, BANNER_NOMES.length).map((i) => BANNER_NOMES[i])
    const simbolos = doisIndices(rng, BANNER_SIMBOLOS.length).map((i) => BANNER_SIMBOLOS[i])
    const icones = doisIndices(rng, BANNER_ICONES.length).map((i) => BANNER_ICONES[i])
    return [1, 2].map((slot) => {
      const i = slot - 1
      const p = paletas[i]
      return montar(slot, {
        nome: `Banner ${nomes[i]} ${p.nome}`,
        descricao: descricaoExclusiva(dataStr, 'Arte única no topo do seu perfil.'),
        icone: icones[i],
        simbolo: simbolos[i],
        cor: p.cor,
        gradiente: `linear-gradient(135deg, ${p.escura} 0%, ${p.cor} 55%, ${p.clara} 100%)`,
      })
    })
  }

  if (tipo === 'tema') {
    return [1, 2].map((slot) => {
      const p = paletas[slot - 1]
      return montar(slot, {
        nome: `Tema ${p.nome}`,
        descricao: descricaoExclusiva(dataStr, 'Cor de destaque única para o app inteiro.'),
        icone: 'fa-palette',
        cor: p.cor,
      })
    })
  }

  if (tipo === 'moldura') {
    const sufixos = doisIndices(rng, MOLDURA_SUFIXOS.length).map((i) => MOLDURA_SUFIXOS[i])
    return [1, 2].map((slot) => {
      const i = slot - 1
      const p = paletas[i]
      return montar(slot, {
        nome: `Moldura ${p.nome} ${sufixos[i]}`,
        descricao: descricaoExclusiva(dataStr, 'Um anel único ao redor do seu avatar.'),
        icone: 'fa-circle',
        cor: p.cor,
      })
    })
  }

  if (tipo === 'cor-nick') {
    return [1, 2].map((slot) => {
      const p = paletas[slot - 1]
      return montar(slot, {
        nome: `Nick ${p.nome}`,
        descricao: descricaoExclusiva(dataStr, 'Seu @nickname numa cor que não volta.'),
        icone: 'fa-font',
        cor: p.cor,
      })
    })
  }

  // emote
  const emotes = doisIndices(rng, EMOTES_SABADO_LISTA.length).map((i) => EMOTES_SABADO_LISTA[i])
  return [1, 2].map((slot) => {
    const i = slot - 1
    return montar(slot, {
      nome: `${emotes[i].nome} de Sábado`,
      descricao: descricaoExclusiva(dataStr, 'Figurinha rara para o chat.'),
      icone: emotes[i].icone,
      cor: paletas[i].cor,
    })
  })
}

/**
 * Os 12 itens exclusivos de um sábado.
 * @param {string} dataStr - data do sábado em 'AAAAMMDD'
 * @returns {Array<Object>} 12 itens (2 por tipo), ou [] se a data não
 *   for um sábado válido
 */
export function gerarItensSabado(dataStr) {
  if (!dataEhSabado(dataStr)) return []
  return TIPOS_SABADO.flatMap((tipo) => gerarDoTipo(dataStr, tipo))
}

// 'AAAAMMDD' é uma data real e cai num sábado? (UTC: a data do ID é a
// data de calendário em America/Sao_Paulo; o dia da semana da data de
// calendário é o mesmo em qualquer fuso.)
function dataEhSabado(dataStr) {
  if (typeof dataStr !== 'string' || !/^\d{8}$/.test(dataStr)) return false
  const ano = Number(dataStr.slice(0, 4))
  const mes = Number(dataStr.slice(4, 6))
  const dia = Number(dataStr.slice(6, 8))
  const data = new Date(Date.UTC(ano, mes - 1, dia))
  return data.getUTCFullYear() === ano
    && data.getUTCMonth() === mes - 1
    && data.getUTCDate() === dia
    && data.getUTCDay() === 6
}

/**
 * Reconstrói um item de sábado a partir do ID, em qualquer dia — é o
 * que faz o item comprado renderizar para sempre.
 * @param {string} id
 * @returns {Object|undefined}
 */
export function buscarItemSabado(id) {
  if (!ehItemSabado(id)) return undefined
  const [, ano, mes, dia, tipo] = REGEX_ID_SABADO.exec(id)
  const dataStr = `${ano}${mes}${dia}`
  if (!dataEhSabado(dataStr)) return undefined
  return gerarDoTipo(dataStr, tipo).find((item) => item.id === id)
}

// --- Sábado em America/Sao_Paulo (o fuso que manda na vitrine) ---
// As regras usam request.time - 3h (UTC-3 fixo, sem horário de verão
// desde 2019); aqui usamos o fuso nomeado, que dá a mesma data.

const FORMATADOR_SP = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function partesSP(agora) {
  const partes = {}
  for (const parte of FORMATADOR_SP.formatToParts(agora)) {
    partes[parte.type] = parte.value
  }
  return partes
}

/**
 * Estado da vitrine de sábado para um instante.
 * @param {Date} [agora]
 * @returns {{ ehSabado: boolean, dataStr: string, itens: Array<Object>,
 *   msAteMeiaNoite: number }}
 */
export function sabadoSP(agora = new Date()) {
  const p = partesSP(agora)
  const dataStr = `${p.year}${p.month}${p.day}`
  const ehSabado = p.weekday === 'Sat'
  const segundosDoDia = Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second)
  return {
    ehSabado,
    dataStr,
    itens: ehSabado ? gerarItensSabado(dataStr) : [],
    msAteMeiaNoite: Math.max(0, (86400 - segundosDoDia) * 1000),
  }
}
