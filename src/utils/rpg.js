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
 * Curva de níveis progressiva (11 dez 2026): cada nível pede 50 XP a
 * mais que o anterior (1→2: 100, 2→3: 150, 3→4: 200...). Mesma régua
 * de src/lib/constants.ts — manter em sincronia.
 */
const XP_BASE_NIVEL = 100
const XP_ACRESCIMO_NIVEL = 50

function xpParaProximoNivel(nivel) {
  return XP_BASE_NIVEL + (Math.max(1, nivel) - 1) * XP_ACRESCIMO_NIVEL
}

function xpAcumuladoParaNivel(nivel) {
  const n = Math.max(1, nivel) - 1
  return n * XP_BASE_NIVEL + (XP_ACRESCIMO_NIVEL / 2) * n * (n - 1)
}

/**
 * Calcula o nível, progresso e insígnias RPG com base no XP total acumulado.
 * @param {number} xpTotal 
 * @returns {Object}
 */
export function calcularProgressoRPG(xpTotal = 0) {
  const xpValido = Math.max(0, Number(xpTotal) || 0)
  let nivel = 1
  while (xpAcumuladoParaNivel(nivel + 1) <= xpValido) nivel += 1
  const xpAtualNivel = xpValido - xpAcumuladoParaNivel(nivel)
  const xpNecessarioNivel = xpParaProximoNivel(nivel)
  const pctNivel = Math.min(100, Math.floor((xpAtualNivel / xpNecessarioNivel) * 100))

  // Encontra o tier correspondente ou cai no padrão de menor nível
  const tierEncontrado = TIERS_RPG.find((tier) => nivel >= tier.minNivel) || TIERS_RPG[TIERS_RPG.length - 1]

  return { 
    nivel, 
    xpAtualNivel, 
    xpNecessarioNivel,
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
  // B-17 (scan 10/12/2026): base limitada a 15 caracteres — 15 + '_' + 4
  // (sufixo do UID) = no máximo 20, consistente com a regra de troca de
  // nickname (3–20 caracteres). Antes a base ia até 50. O `_` final é
  // removido: sem isso, uma base de 15 chars terminada em `_` geraria
  // 21 caracteres (base + '_' do separador + 4 do sufixo).
  const base = (nome || 'atleta')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '_')
    .slice(0, 15)
    .replace(/_+$/, '')
    
  // O sufixo do UID PRECISA ser minúsculo: UIDs do Firebase Auth contêm
  // letras maiúsculas e a regra de criação do perfil só aceita
  // ^[a-z0-9_]{3,60}$ — sem o toLowerCase, o setDoc do perfil é negado
  // (permission-denied) e o login volta silenciosamente para a tela inicial.
  const sufixoUid = uid && typeof uid === 'string' ? uid.substring(0, 4).toLowerCase() : Math.random().toString(36).substring(2, 6)
  return `${base}_${sufixoUid}`
}

/**
 * Ids conhecidos de conquistas — a lista de verdade (ver CONQUISTAS
 * abaixo). M-11: gerarIdConquistas e qualquer persistência de conquistas
 * só aceitam ids desta lista; ids desconhecidos são descartados antes
 * de persistir, para um array forjado no documento não virar selo.
 */
export const CONQUISTAS_IDS = new Set([
  'primeiro_checkin',
  'streak_3',
  'streak_7',
  'streak_30',
  'lvl_5',
  'fotos_5',
  'amigos_3',
  'meta_perfeita',
])

/**
 * Filtra uma lista de ids de conquistas, mantendo só os conhecidos.
 * @param {Array} ids
 * @returns {Array<string>}
 */
export function filtrarConquistasValidas(ids) {
  if (!Array.isArray(ids)) return []
  return [...new Set(ids.filter((id) => typeof id === 'string' && CONQUISTAS_IDS.has(id)))]
}

/**
 * Avalia o perfil do usuário e retorna IDs de conquistas desbloqueadas.
 * M-11: os ids retornados passam pela validação contra CONQUISTAS_IDS
 * (nunca sai daqui um id desconhecido) e as entradas são higienizadas
 * (números negativos ou não-numéricos viram 0).
 * @param {Object} dadosAtleta 
 * @returns {Array<string>}
 */
export function gerarIdConquistas({ streak = 0, checkinsTotal = 0, xp = 0, historicoFotos = [], amigos = [], metasConcluidasHoje = [] } = {}) {
  const streakValido = Math.max(0, Number(streak) || 0)
  const checkinsValidos = Math.max(0, Number(checkinsTotal) || 0)
  const xpValido = Math.max(0, Number(xp) || 0)
  const ids = []
  
  if (checkinsValidos >= 1) ids.push('primeiro_checkin')
  if (streakValido >= 3) ids.push('streak_3')
  if (streakValido >= 7) ids.push('streak_7')
  if (streakValido >= 30) ids.push('streak_30')
  if (calcularProgressoRPG(xpValido).nivel >= 5) ids.push('lvl_5')
  if (Array.isArray(historicoFotos) && historicoFotos.length >= 5) ids.push('fotos_5')
  if (Array.isArray(amigos) && amigos.length >= 3) ids.push('amigos_3')
  // Dia Perfeito = as 9 metas DIÁRIAS (a semanal de peso não conta,
  // igual ao bônus em utils/metas.js).
  const METAS_DIARIAS_IDS = ['agua','frutas','esteira','abdomen','salada','treino_dia','sono_7h','passos_10k','alongamento']
  if (Array.isArray(metasConcluidasHoje) && METAS_DIARIAS_IDS.every((id) => metasConcluidasHoje.includes(id))) ids.push('meta_perfeita')
  
  return filtrarConquistasValidas(ids)
}

/**
 * Metadados das 8 conquistas do app. Cada item corresponde a um id
 * retornado por gerarIdConquistas. `icone` é o nome do desenho
 * lucide (resolvido em components/Icone.jsx); `cor` é a classe
 * Tailwind de texto usada quando a conquista está desbloqueada.
 */
export const CONQUISTAS = [
  { id: 'primeiro_checkin', nome: 'Primeiro Check-in', descricao: 'Complete seu primeiro check-in na academia', icone: 'dumbbell', cor: 'text-emerald-400' },
  { id: 'streak_3', nome: 'Em Chamas', descricao: '3 dias seguidos de check-in', icone: 'flame', cor: 'text-orange-400' },
  { id: 'streak_7', nome: 'Uma Semana de Fogo', descricao: '7 dias seguidos de check-in', icone: 'flame-kindling', cor: 'text-red-400' },
  { id: 'streak_30', nome: 'Lenda da Constância', descricao: '30 dias seguidos de check-in', icone: 'crown', cor: 'text-yellow-400' },
  { id: 'lvl_5', nome: 'Nível 5', descricao: 'Alcance o nível 5', icone: 'medal', cor: 'text-purple-400' },
  { id: 'fotos_5', nome: 'Coleção de Evolução', descricao: 'Salve 5 fotos de evolução', icone: 'camera', cor: 'text-sky-400' },
  { id: 'amigos_3', nome: 'Esquadrão', descricao: 'Tenha 3 amigos no app', icone: 'users', cor: 'text-blue-400' },
  { id: 'meta_perfeita', nome: 'Dia Perfeito', descricao: 'Complete as metas do dia em um único dia', icone: 'star', cor: 'text-amber-400' },
]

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
