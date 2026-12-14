// Decisão pura de bloqueio por e-mail não confirmado (item 2 da rodada
// de segurança de 14 dez 2026).
//
// Só bloqueia conta de e-mail/senha ainda não confirmada:
// - sem usuário (deslogado) não bloqueia — quem trata é a tela de login;
// - visitante anônimo do perfil público nunca bloqueia;
// - e-mail já confirmado nunca bloqueia;
// - conta com Google vinculado não bloqueia, mesmo se emailVerified
//   estiver false no objeto local: o Google já verificou a identidade
//   dessa conta, e travar quem entra pelo Google seria um falso
//   positivo (o dono do app entra com Google).
//
// Função pura e sem dependências de propósito: dá para testar em node
// com usuários simulados, sem Firebase.
export function deveBloquearEmailNaoConfirmado(user) {
  if (!user || user.isAnonymous || user.emailVerified) return false
  const provedores = Array.isArray(user.providerData) ? user.providerData : []
  const temSenha = provedores.some((p) => p?.providerId === 'password')
  const temGoogle = provedores.some((p) => p?.providerId === 'google.com')
  return temSenha && !temGoogle
}
