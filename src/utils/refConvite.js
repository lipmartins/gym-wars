// Referência de convite (`?ref=<nickname>`) guardada no aparelho.
//
// Fica separado de utils/convites.js de propósito: a abertura do app
// (App guarda o ref da URL; AuthContext lê/limpa na criação do
// perfil) só precisa destas funções de localStorage — importar daqui
// evita puxar o módulo inteiro de convites (consultas e recompensas
// no Firestore) para o bundle inicial. convites.js reexporta estas
// funções, então quem já importava de lá continua funcionando.

export const CHAVE_REF_CONVITE = 'gymwars_ref'

export const NICK_VALIDO = /^[a-z0-9_]{3,20}$/

// Lê `?ref=` da URL e guarda em localStorage. Só guarda nickname com
// formato válido; sobrescreve um ref já guardado — o último link
// aberto é o que vale.
export function guardarRefConviteDaUrl() {
  try {
    const params = new URLSearchParams(window.location.search)
    const ref = (params.get('ref') || '').trim().toLowerCase()
    if (!ref || !NICK_VALIDO.test(ref)) return null
    window.localStorage.setItem(CHAVE_REF_CONVITE, ref)
    return ref
  } catch {
    return null
  }
}

export function lerRefConvite() {
  try {
    const ref = (window.localStorage.getItem(CHAVE_REF_CONVITE) || '').trim().toLowerCase()
    return NICK_VALIDO.test(ref) ? ref : null
  } catch {
    return null
  }
}

export function limparRefConvite() {
  try {
    window.localStorage.removeItem(CHAVE_REF_CONVITE)
  } catch {
    // Sem localStorage, não há o que limpar.
  }
}
