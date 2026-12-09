// Evolução de peso (item 3 da terceira rodada): junta as duas fontes de
// peso do usuário num único histórico ordenado por data, pronto para o
// gráfico, e resume os números exibidos na tela Minha Evolução.
//
// Fontes:
// 1. `historicoPeso` — array no documento privado
//    `users/{uid}/privado/dados`, alimentado pela meta semanal
//    "Registrar o peso da semana" (ver utils/metas.js):
//    [{ data: 'YYYY-MM-DD', peso: 82.5 }, ...]
// 2. Registros da subcoleção privada `users/{uid}/evolucao` (ver
//    utils/evolucao.js), que também guardam `peso` quando informado no
//    formulário de novo registro.
//
// Regra de mesclagem: uma entrada por data. Em caso de conflito na mesma
// data, vale o `historicoPeso` (registro oficial da meta semanal); os
// registros de evolução só completam as datas que não estão nele.
// Entradas sem peso válido (<= 0 ou não numérico) são descartadas.

/**
 * Mescla as fontes de peso e devolve a lista ordenada por data crescente.
 * @param {Array<{ data: string, peso: number }>} [historicoPeso]
 * @param {Array<{ data: string, peso: number|null }>} [registrosEvolucao]
 * @returns {Array<{ data: string, peso: number }>}
 */
export function mesclarHistoricoPeso(historicoPeso, registrosEvolucao) {
  const porData = new Map()

  const adicionar = (data, peso) => {
    if (!data || typeof data !== 'string') return
    const pesoNum = Number(peso)
    if (!Number.isFinite(pesoNum) || pesoNum <= 0) return
    if (!porData.has(data)) porData.set(data, { data, peso: pesoNum })
  }

  if (Array.isArray(historicoPeso)) {
    historicoPeso.forEach((item) => item && adicionar(item.data, item.peso))
  }
  if (Array.isArray(registrosEvolucao)) {
    registrosEvolucao.forEach((reg) => reg && adicionar(reg.data, reg.peso))
  }

  return [...porData.values()].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0))
}

/**
 * Resume o histórico de peso para os cartões de estatística.
 * Retorna null quando há menos de 2 registros (sem variação para mostrar).
 * @param {Array<{ data: string, peso: number }>} pontos
 * @returns {{ inicial: number, atual: number, variacao: number, total: number, primeiraData: string, ultimaData: string } | null}
 */
export function resumirPeso(pontos) {
  if (!Array.isArray(pontos) || pontos.length < 2) return null
  const inicial = pontos[0].peso
  const atual = pontos[pontos.length - 1].peso
  return {
    inicial,
    atual,
    variacao: Number((atual - inicial).toFixed(1)),
    total: pontos.length,
    primeiraData: pontos[0].data,
    ultimaData: pontos[pontos.length - 1].data,
  }
}

/**
 * Formata um peso em pt-BR com 1 casa decimal, ex.: 82,5.
 * @param {number} peso
 * @returns {string}
 */
export function formatarPeso(peso) {
  return Number(peso).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

/**
 * Formata a variação de peso com sinal, ex.: "-2,5 kg" ou "+1,0 kg".
 * @param {number} variacao
 * @returns {string}
 */
export function formatarVariacaoPeso(variacao) {
  const sinal = variacao > 0 ? '+' : ''
  return `${sinal}${formatarPeso(variacao)} kg`
}
