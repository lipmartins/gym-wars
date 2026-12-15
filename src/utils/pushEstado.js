// Estado leve do push: chave VAPID configurada e permissão atual.
//
// Fica separado de utils/pushNotificacoes.js de propósito: o modal
// de lembrete de check-in (montado na abertura do app) só precisa
// destas checagens síncronas para decidir se oferece o lembrete —
// importar daqui evita puxar o módulo inteiro de push (token FCM,
// migração, service worker) para o bundle inicial. pushNotificacoes.js
// reexporta estas funções para compatibilidade.

export const CHAVE_VAPID = import.meta.env.VITE_FIREBASE_VAPID_KEY || ''

// A chave pública VAPID já foi configurada (Vercel/.env)? Sem ela não
// adianta oferecer o lembrete — o pedido de permissão falharia.
export function pushConfigurado() {
  return Boolean(CHAVE_VAPID)
}

// Estado atual da permissão: 'granted' | 'denied' | 'default' |
// 'indisponivel' (navegador sem Notification, ex.: iOS não instalado).
export function estadoPermissaoPush() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'indisponivel'
  return Notification.permission
}
