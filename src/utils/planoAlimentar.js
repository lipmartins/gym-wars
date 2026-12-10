// Normalização do plano alimentar da IA.
//
// A IA já devolveu o plano com chaves diferentes das que a aba
// Alimentação lê (refeicao1..refeicao5 em vez de cafeDaManha, almoco,
// lanche, jantar e ceia), e a aba ficava vazia mesmo com o plano salvo.
// Este normalizador é usado em dois lugares:
//   1. AssistenteScreen — ao salvar o plano novo gerado pela IA.
//   2. TreinoScreen — ao exibir o plano, para que planos JÁ SALVOS com
//      as chaves antigas apareçam sem precisar pedir o plano de novo.
//
// Chaves canônicas (as que a aba Alimentação lê):
//   cafeDaManha, almoco, lanche, jantar, ceia, dicaEspecial

export const CHAVES_PLANO_ALIMENTAR = [
  'cafeDaManha',
  'almoco',
  'lanche',
  'jantar',
  'ceia',
  'dicaEspecial',
]

// Variantes que a IA pode devolver, mapeadas para a chave canônica.
const MAPA_VARIANTES = {
  // Formato antigo da IA: refeicao1..refeicao5
  refeicao1: 'cafeDaManha',
  refeicao2: 'almoco',
  refeicao3: 'lanche',
  refeicao4: 'jantar',
  refeicao5: 'ceia',
  // Variações de grafia
  cafe_da_manha: 'cafeDaManha',
  cafeDaManhã: 'cafeDaManha',
  caféDaManhã: 'cafeDaManha',
  'café da manhã': 'cafeDaManha',
  almoço: 'almoco',
  lancheDaTarde: 'lanche',
  lanche_tarde: 'lanche',
  lancheDaTarde2: 'lanche',
  dica: 'dicaEspecial',
  dicaDoMestre: 'dicaEspecial',
}

/**
 * Normaliza um plano alimentar (objeto vindo da IA ou do Firestore)
 * para as chaves canônicas.
 *
 * - Aceita valores string ou array (array é juntado com quebra de linha).
 * - A chave canônica tem precedência sobre a variante: se o objeto já
 *   traz cafeDaManha e também refeicao1, fica o valor de cafeDaManha.
 * - Chaves desconhecidas são descartadas (a aba só lê as 6 canônicas).
 * - SEGURANÇA: só aceita objeto simples com no máximo 50 KB — um
 *   conteúdo maior (ex.: prompt injection tentando inflar o documento
 *   do usuário) não é salvo nem exibido.
 *
 * @param {any} rawPlano
 * @returns {Object|null} objeto normalizado, ou null se inválido
 */
export function normalizarPlanoAlimentar(rawPlano) {
  if (!rawPlano || typeof rawPlano !== 'object' || Array.isArray(rawPlano)) return null
  try {
    if (JSON.stringify(rawPlano).length > 50 * 1024) return null
  } catch {
    return null
  }

  const normalizarValor = (valor) => {
    if (Array.isArray(valor)) {
      return valor
        .map((item) => String(item ?? '').trim())
        .filter(Boolean)
        .join('\n')
    }
    if (typeof valor === 'string') return valor.trim()
    if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor)
    return ''
  }

  const resultado = {}

  // 1ª passada: chaves canônicas (têm precedência).
  for (const chave of CHAVES_PLANO_ALIMENTAR) {
    if (rawPlano[chave] !== undefined && rawPlano[chave] !== null) {
      const valor = normalizarValor(rawPlano[chave])
      if (valor) resultado[chave] = valor
    }
  }

  // 2ª passada: variantes, só preenchem o que ainda está vazio.
  for (const [variante, canonica] of Object.entries(MAPA_VARIANTES)) {
    if (resultado[canonica]) continue
    if (rawPlano[variante] !== undefined && rawPlano[variante] !== null) {
      const valor = normalizarValor(rawPlano[variante])
      if (valor) resultado[canonica] = valor
    }
  }

  // Nenhuma chave reconhecida: trata como inválido (nada para salvar
  // nem exibir — a aba usa o plano vazio e o salvamento é ignorado).
  if (Object.keys(resultado).length === 0) return null

  return resultado
}

/** Plano vazio, no formato canônico, para a aba Alimentação. */
export function planoAlimentarVazio() {
  return {
    cafeDaManha: '',
    almoco: '',
    lanche: '',
    jantar: '',
    ceia: '',
    dicaEspecial: '',
  }
}
