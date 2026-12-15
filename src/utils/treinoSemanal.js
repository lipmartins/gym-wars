// Normalização do plano de treino semanal, compartilhada entre a tela
// de Treino e o card "Treino Hoje" da Home. Antes cada tela lia o plano
// do seu jeito: a Home só aceitava objeto com lista por dia e mostrava
// "Nenhum treino definido" para formatos que a tela de Treino exibia
// normalmente (JSON em string, lista de dias, valor em string, chaves
// extensas/com acento vindas da IA).

export function normalizarChaveDia(str = '') {
  const keyLower = String(str).toLowerCase()
  if (keyLower.includes('seg')) return 'seg'
  if (keyLower.includes('ter')) return 'ter'
  if (keyLower.includes('qua')) return 'qua'
  if (keyLower.includes('qui')) return 'qui'
  if (keyLower.includes('sex')) return 'sex'
  if (keyLower.includes('sab') || keyLower.includes('sáb')) return 'sab'
  if (keyLower.includes('dom')) return 'dom'
  return null
}

function formatarExercicio(ex) {
  if (typeof ex === 'string') return ex
  if (typeof ex === 'object' && ex !== null) {
    return `${ex.nome || 'Exercício'} ${ex.series ? `(${ex.series}x${ex.repeticoes || ''})` : ''}`
  }
  return String(ex)
}

/**
 * Converte qualquer formato salvo do plano para
 * { seg: [...], ter: [...], qua: [...], qui: [...], sex: [...], sab: [...], dom: [...] }
 * com exercícios já formatados em string.
 */
export function normalizarTreinoSemanal(usuarioDados) {
  let raw =
    usuarioDados?.treinoMensal ||
    usuarioDados?.treinoAtual ||
    usuarioDados?.treino ||
    usuarioDados?.treino_semanal ||
    {}

  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      raw = {}
    }
  }

  const resultado = { seg: [], ter: [], qua: [], qui: [], sex: [], sab: [], dom: [] }

  if (Array.isArray(raw)) {
    raw.forEach((item) => {
      if (!item) return
      const key = normalizarChaveDia(item.dia || item.diaChave || 'seg')
      const exList = Array.isArray(item.exercicios)
        ? item.exercicios.map(formatarExercicio)
        : [String(item.descricao || item.nome || item)]
      if (key && resultado[key]) {
        resultado[key] = [...resultado[key], ...exList]
      }
    })
    return resultado
  }

  if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([chave, valor]) => {
      const chaveNormalizada = normalizarChaveDia(chave)
      if (!chaveNormalizada || !resultado[chaveNormalizada]) return
      if (Array.isArray(valor)) {
        resultado[chaveNormalizada] = valor.map(formatarExercicio)
      } else if (typeof valor === 'string' && valor.trim()) {
        resultado[chaveNormalizada] = [valor]
      }
    })
  }

  return resultado
}

/** Exercícios do dia de hoje (chave curta seg/ter/...), já formatados. */
export function treinoDeHoje(usuarioDados, data = new Date()) {
  const chaves = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab']
  return normalizarTreinoSemanal(usuarioDados)[chaves[data.getDay()]] || []
}
