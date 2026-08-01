export function calcularProgressoRPG(xpTotal = 0) {
  const nivel = Math.floor(xpTotal / 100) + 1
  const xpAtualNivel = xpTotal % 100
  const pctNivel = xpAtualNivel // Como cada nível tem 100 XP, o resto já é a porcentagem exata (0 a 100)

  let titulo = '🥉 Novato'
  let frameClass = 'avatar-frame-1'
  let frameColor = 'ring-amber-700/50'
  let titleColor = 'text-amber-600'

  if (nivel >= 5) {
    titulo = '👑 Lenda da Academia'
    frameClass = 'avatar-frame-5'
    frameColor = 'ring-yellow-400 shadow-lg shadow-yellow-500/20'
    titleColor = 'text-yellow-400 font-bold'
  } else if (nivel === 4) {
    titulo = '⚔️ Titã'
    frameClass = 'avatar-frame-4'
    frameColor = 'ring-purple-500'
    titleColor = 'text-purple-400 font-bold'
  } else if (nivel === 3) {
    titulo = '🥇 Gladiador'
    frameClass = 'avatar-frame-3'
    frameColor = 'ring-blue-400'
    titleColor = 'text-blue-400'
  } else if (nivel === 2) {
    titulo = '🥈 Guerreiro'
    frameClass = 'avatar-frame-2'
    frameColor = 'ring-emerald-400'
    titleColor = 'text-emerald-400'
  }

  return { 
    nivel, 
    xpAtualNivel, 
    pctNivel, 
    titulo, 
    frameClass, 
    frameColor, 
    titleColor 
  }
}

export function gerarNickname(nome, uid) {
  const base = (nome || 'atleta')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '_')
  return `${base}_${uid.substring(0, 4)}`
}

export function gerarIdConquistas({ streak = 0, checkinsTotal = 0, xp = 0, historicoFotos = [], amigos = [], metasConcluidasHoje = [] }) {
  const ids = []
  if (checkinsTotal >= 1) ids.push('primeiro_checkin')
  if (streak >= 3) ids.push('streak_3')
  if (streak >= 7) ids.push('streak_7')
  if (streak >= 30) ids.push('streak_30')
  if (calcularProgressoRPG(xp).nivel >= 5) ids.push('lvl_5')
  if ((historicoFotos || []).length >= 5) ids.push('fotos_5')
  if ((amigos || []).length >= 3) ids.push('amigos_3')
  if ((metasConcluidasHoje || []).length >= 5) ids.push('meta_perfeita')
  return ids
}

export function dataLocalKey(date = new Date()) {
  const ano = date.getFullYear()
  const mes = String(date.getMonth() + 1).padStart(2, '0')
  const dia = String(date.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

export function dataLocalKeyFromYMD(ano, mes, dia) {
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

export function dataPtBR(date = new Date()) {
  return date.toLocaleDateString('pt-BR')
}

export function nomeDiaHoje() {
  const dias = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']
  return dias[new Date().getDay()]
}

export function sanitizeForAttr(str) {
  if (str == null) return ''
  return String(str).replace(/'/g, "\\'").replace(/"/g, '\\"')
}

export function dataUrlFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => resolve(e.target.result)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}
