// Figurinhas da semana — módulo PURO (sem Firebase), para a rotação
// ser testável em Node e espelhada nas regras do Firestore.
//
// Pedido de Filipe (17 dez 2026): as figurinhas da loja renovam a
// cada semana. O conjunto total tem 18 figurinhas divididas em 3
// grupos de 6; a cada semana (segunda a domingo, mesma semana dos
// duelos/desafios) um grupo fica à venda na loja, em rotação
// determinística: grupo = (semanas desde a segunda 1970-01-05) % 3.
// Todo mundo vê o mesmo grupo na mesma semana, sem ação manual.
//
// Figurinha comprada é do usuário para sempre (coleção não some
// quando a semana vira e continua usável no chat); o que rotaciona é
// só a OFERTA na loja. As regras do Firestore espelham os grupos e a
// conta da semana (figurinhaDaSemanaValida em firestore.rules) —
// MANTER SINCRONIZADO: mudar grupo/id aqui exige mudar lá também.

export const GRUPOS_FIGURINHAS = [
  ['emote-forca', 'emote-fogo', 'emote-trofeu', 'emote-coracao', 'emote-boxe', 'emote-hidratacao'],
  ['emote-raio', 'emote-bravo', 'emote-coroa', 'emote-flor', 'emote-levantamento', 'emote-salada'],
  ['emote-brilho', 'emote-zen', 'emote-proteina', 'emote-foguete', 'emote-braco-robo', 'emote-fone'],
]

export const TODAS_FIGURINHAS = GRUPOS_FIGURINHAS.flat()

const MS_DIA = 86400000
// 1970-01-05 foi a primeira segunda-feira da época Unix (dia 4).
const DIA_SEGUNDA_EPOCA = 4

/**
 * Segunda-feira da semana da data (horário local), à meia-noite.
 * @param {Date} data
 * @returns {Date}
 */
function segundaDaSemana(data) {
  const d = new Date(data)
  d.setHours(0, 0, 0, 0)
  const diaSemana = d.getDay() // 0 = domingo, 1 = segunda, ...
  const diff = diaSemana === 0 ? -6 : 1 - diaSemana
  d.setDate(d.getDate() + diff)
  return d
}

/**
 * Índice do grupo de figurinhas da semana da data (0, 1 ou 2).
 * A conta usa os dias UTC da segunda-feira local — a mesma conta das
 * regras do Firestore (data local de São Paulo), para cliente e
 * regras concordarem sobre qual grupo está à venda.
 * @param {Date} [data]
 * @returns {number}
 */
export function indiceGrupoFigurinhas(data = new Date()) {
  const segunda = segundaDaSemana(data)
  const dias = Math.floor(
    Date.UTC(segunda.getFullYear(), segunda.getMonth(), segunda.getDate()) / MS_DIA
  )
  const semanas = Math.floor((dias - DIA_SEGUNDA_EPOCA) / 7)
  return ((semanas % 3) + 3) % 3
}

/**
 * Ids das figurinhas à venda na semana da data.
 * @param {Date} [data]
 * @returns {Array<string>}
 */
export function figurinhasDaSemanaIds(data = new Date()) {
  return GRUPOS_FIGURINHAS[indiceGrupoFigurinhas(data)]
}

/**
 * A figurinha está à venda na semana da data?
 * @param {string} id
 * @param {Date} [data]
 * @returns {boolean}
 */
export function ehFigurinhaDaSemana(id, data = new Date()) {
  return figurinhasDaSemanaIds(data).includes(id)
}

/**
 * Dias restantes da oferta atual contando hoje (segunda = 7,
 * domingo = 1, o último dia).
 * @param {Date} [data]
 * @returns {number}
 */
export function diasRestantesFigurinhas(data = new Date()) {
  const diaSemana = data.getDay() // 0 = domingo ... 6 = sábado
  return diaSemana === 0 ? 1 : 8 - diaSemana
}
