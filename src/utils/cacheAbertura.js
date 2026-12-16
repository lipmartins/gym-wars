// Cache local de abertura (16 dez 2026): último perfil conhecido,
// guardado no aparelho para a Home pintar na hora ao reabrir o app,
// sem esperar a restauração da sessão do Firebase Auth (IndexedDB +
// renovação de token/App Check na rede), que no iPhone segurava a
// splash por muitos segundos.
//
// Segurança: isto é só PINTURA. Nenhum dado é buscado nem gravado com
// base neste cache — Firestore/Auth continuam exigindo a sessão real
// e as regras valem como sempre. O cache só é gravado para conta já
// liberada (Google ou e-mail confirmado): conta de senha não
// confirmada nunca ganha cache, então o bloqueio fail-closed não é
// contornado nem por um instante. Logout, sessão ausente ou bloqueio
// apagam o cache. Campos pessoais do documento privado (e-mail,
// peso, dieta etc.) NÃO entram: só o que a Home mostra.
const CHAVE = 'gymwars:cacheAbertura:v1'
const IDADE_MAXIMA_MS = 30 * 24 * 60 * 60 * 1000
const TETO_PHOTO_URL = 30 * 1024

const CAMPOS_HOME = [
  'nickname', 'nome', 'xp', 'xpTemporada', 'moedas', 'streak',
  'escudos', 'checkinsTotal', 'dataUltimoCheckin', 'amigos',
  'itensComprados', 'itensEquipados', 'academia', 'photoURL',
  'ultimoCheckinLocalizacao', 'treinoAtual', 'indicadoPor',
]

export function salvarCacheAbertura(uid, perfil, liberado) {
  try {
    if (!uid || !perfil || !liberado) return
    const dados = {}
    for (const campo of CAMPOS_HOME) {
      if (perfil[campo] !== undefined) dados[campo] = perfil[campo]
    }
    if (typeof dados.photoURL === 'string' && dados.photoURL.length > TETO_PHOTO_URL) {
      delete dados.photoURL
    }
    if (!dados.nickname) return
    localStorage.setItem(CHAVE, JSON.stringify({
      uid, perfil: dados, liberado: true, salvoEm: Date.now(),
    }))
  } catch { /* sem localStorage: abertura segue o caminho normal */ }
}

export function lerCacheAbertura() {
  try {
    const bruto = localStorage.getItem(CHAVE)
    if (!bruto) return null
    const cache = JSON.parse(bruto)
    if (!cache?.uid || !cache?.perfil?.nickname || cache.liberado !== true) return null
    if (!cache.salvoEm || Date.now() - cache.salvoEm > IDADE_MAXIMA_MS) return null
    return cache
  } catch {
    return null
  }
}

export function limparCacheAbertura() {
  try { localStorage.removeItem(CHAVE) } catch { /* ignore */ }
}

// Usuário provisório só para a primeira pintura enquanto a sessão
// real restaura. emailVerified/providerData fazem a regra de bloqueio
// não disparar — o que é seguro porque o cache só existe para conta
// que já estava liberada, e a decisão real substitui isto assim que
// o Auth responde (inclusive apagando o cache se algo mudou).
export function usuarioProvisorioDoCache(cache) {
  if (!cache) return null
  return {
    uid: cache.uid,
    isAnonymous: false,
    emailVerified: true,
    providerData: [{ providerId: 'cache-local' }],
    provisorio: true,
  }
}
