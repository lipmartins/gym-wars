// SEGURANÇA (FUNC-5, auditoria XSS 10/12/2026): URL segura para <img>.
// Só `https://` ou `data:image/` — nunca `javascript:`, `data:text/html`
// ou `data:image/svg+xml` com script embutido. O <img> moderno não
// executa `javascript:` nem script de SVG em contexto de imagem, mas a
// regra do Firestore de mensagens (fotoChatValida) aceita qualquer
// `data:` e qualquer string não-`data:` — então a validação é feita
// AQUI, na renderização, que é o que decide se algo executa. Usado no
// ChatScreen (foto do check-in) e no Avatar (foto de perfil de outro
// usuário). Nunca lança exceção.
//
// Fica separado de utils/photoStorage.js de propósito: o Avatar (na
// abertura do app) só precisa desta checagem — importar daqui evita
// puxar upload/compressão de foto para o bundle inicial.
// photoStorage.js reexporta a função para compatibilidade.
/**
 * @param {unknown} url
 * @returns {boolean}
 */
export function ehFotoSegura(url) {
  if (!url || typeof url !== 'string') return false
  const u = url.trim()
  return u.startsWith('https://') || u.startsWith('data:image/')
}
