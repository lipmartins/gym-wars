/**
 * Tiers de progressão e patentes do sistema de RPG
 */
const TIERS_RPG = [
  { 
    minNivel: 5, 
    titulo: '👑 Lenda da Academia', 
    frameClass: 'avatar-frame-5', 
    frameColor: 'ring-yellow-400 shadow-lg shadow-yellow-500/20', 
    titleColor: 'text-yellow-400 font-bold' 
  },
  { 
    minNivel: 4, 
    titulo: '⚔️ Titã', 
    frameClass: 'avatar-frame-4', 
    frameColor: 'ring-purple-500', 
    titleColor: 'text-purple-400 font-bold' 
  },
  { 
    minNivel: 3, 
    titulo: '🥇 Gladiador', 
    frameClass: 'avatar-frame-3', 
    frameColor: 'ring-blue-400', 
    titleColor: 'text-blue-400' 
  },
  { 
    minNivel: 2, 
    titulo: '🥈 Guerreiro', 
    frameClass: 'avatar-frame-2', 
    frameColor: 'ring-emerald-400', 
    titleColor: 'text-emerald-400' 
  },
  { 
    minNivel: 1, 
    titulo: '🥉 Novato', 
    frameClass: 'avatar-frame-1', 
    frameColor: 'ring-amber-700/50', 
    titleColor: 'text-amber-600' 
  }
]

/**
 * Calcula o nível, progresso e insígnias RPG com base no XP total acumulado.
 * @param {number} xpTotal 
 * @returns {Object}
 */
export function calcularProgressoRPG(xpTotal = 0) {
  const xpValido = Math.max(0, Number(xpTotal) || 0)
  const nivel = Math.floor(xpValido / 100) + 1
  const xpAtualNivel = xpValido % 100
  const pctNivel = xpAtualNivel

  // Encontra o tier correspondente ou cai no padrão de menor nível
  const tierEncontrado = TIERS_RPG.find((tier) => nivel >= tier.minNivel) || TIERS_RPG[TIERS_RPG.length - 1]

  return { 
    nivel, 
    xpAtualNivel, 
    pctNivel, 
    titulo: tierEncontrado.titulo, 
    frameClass: tierEncontrado.frameClass, 
    frameColor: tierEncontrado.frameColor, 
    titleColor: tierEncontrado.titleColor 
  }
}

/**
 * Gera um nickname limpo e seguro a partir do nome e UID do usuário.
 * @param {string} nome 
 * @param {string} uid 
 * @returns {string}
 */
export function gerarNickname(nome, uid) {
  const base = (nome || 'atleta')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '_')
    
  const sufixoUid = uid && typeof uid === 'string' ? uid.substring(0, 4) : Math.random().toString(36).substring(2, 6)
  return `${base}_${sufixoUid}`
}

/**
 * Avalia o perfil do usuário e retorna IDs de conquistas desbloqueadas.
 * @param {Object} dadosAtleta 
 * @returns {Array<string>}
 */
export function gerarIdConquistas({ streak = 0, checkinsTotal = 0, xp = 0, historicoFotos = [], amigos = [], metasConcluidasHoje = [] } = {}) {
  const ids = []
  
  if (checkinsTotal >= 1) ids.push('primeiro_checkin')
  if (streak >= 3) ids.push('streak_3')
  if (streak >= 7) ids.push('streak_7')
  if (streak >= 30) ids.push('streak_30')
  if (calcularProgressoRPG(xp).nivel >= 5) ids.push('lvl_5')
  if (Array.isArray(historicoFotos) && historicoFotos.length >= 5) ids.push('fotos_5')
  if (Array.isArray(amigos) && amigos.length >= 3) ids.push('amigos_3')
  if (Array.isArray(metasConcluidasHoje) && metasConcluidasHoje.length >= 5) ids.push('meta_perfeita')
  
  return ids
}

/**
 * Retorna a string de data local no formato YYYY-MM-DD.
 * @param {Date} date 
 * @returns {string}
 */
export function dataLocalKey(date = new Date()) {
  const ano = date.getFullYear()
  const mes = String(date.getMonth() + 1).padStart(2, '0')
  const dia = String(date.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

/**
 * Constrói a chave de data YYYY-MM-DD a partir de ano, mês e dia explícitos.
 */
export function dataLocalKeyFromYMD(ano, mes, dia) {
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

/**
 * Retorna a data formatada no padrão brasileiro (DD/MM/YYYY).
 */
export function dataPtBR(date = new Date()) {
  return date.toLocaleDateString('pt-BR')
}

/**
 * Retorna o nome do dia da semana atual em português.
 */
export function nomeDiaHoje() {
  const dias = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']
  return dias[new Date().getDay()]
}

/**
 * Sanitiza strings para uso seguro em atributos HTML.
 */
export function sanitizeForAttr(str) {
  if (str == null) return ''
  return String(str).replace(/'/g, "\\'").replace(/"/g, '\\"')
}

/**
 * Converte um arquivo File em Data URL (Base64).
 */
export function dataUrlFromFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      return reject(new Error('Nenhum arquivo fornecido para conversão.'))
    }
    const reader = new FileReader()
    reader.onload = (e) => resolve(e.target.result)
    reader.onerror = (error) => reject(error)
    reader.readAsDataURL(file)
  })
}
