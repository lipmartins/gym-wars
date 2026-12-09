import app, { db } from '../firebase'
import { getMessaging, getToken, deleteToken, onMessage, isSupported } from 'firebase/messaging'
import { doc, updateDoc, arrayUnion, arrayRemove } from 'firebase/firestore'

// Push via Firebase Cloud Messaging (FCM) — preparação.
//
// O que este módulo FAZ (tudo opcional e sem risco ao build):
//   - verifica se o navegador suporta push (isSupported);
//   - pede permissão de notificações ao usuário;
//   - registra o service worker `public/firebase-messaging-sw.js`;
//   - obtém o token FCM e o salva em `users/{uid}.fcmTokens`;
//   - escuta mensagens com o app aberto (onMessage).
//
// O que este módulo NÃO faz (falta para o push funcionar de ponta a
// ponta — ver "O que falta" no fim do arquivo):
//   - não há servidor/Cloud Function enviando as mensagens — o FCM
//     precisa de um emissor com a chave do servidor. Sem ele, o token
//     fica guardado mas nenhuma notificação push chega.
//   - a chave pública VAPID precisa existir como
//     VITE_FIREBASE_VAPID_KEY no .env (ver Firebase Console >
//     Configurações do projeto > Cloud Messaging > "Par de chaves").
//
// Uso (a cargo do coordenador — nada aqui roda sozinho):
//   import { solicitarPermissaoPush, escutarMensagensEmPrimeiroPlano } from '../utils/pushNotificacoes'
//   // p.ex. no App, após o login:
//   solicitarPermissaoPush(user.uid)
//   escutarMensagensEmPrimeiroPlano((payload) => toast.showToast(payload?.notification?.title || 'Nova notificação', 'info'))
//
// Todas as funções são seguras de chamar em qualquer ambiente: se o
// navegador não suportar push, se a VAPID key não estiver configurada
// ou se o usuário negar a permissão, devolvem { sucesso: false,
// motivo } sem lançar erro e sem afetar o resto do app.

const CHAVE_VAPID = import.meta.env.VITE_FIREBASE_VAPID_KEY || ''

let _messaging = null
let _suporteVerificado = null

async function obterMessaging() {
  if (_messaging) return _messaging
  if (_suporteVerificado === null) {
    _suporteVerificado = await isSupported().catch(() => false)
  }
  if (!_suporteVerificado) return null
  try {
    _messaging = getMessaging(app)
    return _messaging
  } catch (err) {
    console.error('Erro ao iniciar Firebase Messaging:', err)
    return null
  }
}

// Diz se este navegador suporta notificações push do FCM.
export async function suportaPush() {
  if (typeof window === 'undefined') return false
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return false
  const messaging = await obterMessaging()
  return messaging !== null
}

// Pede permissão, registra o service worker, obtém o token FCM e o
// salva no perfil do usuário. Deve ser chamada a partir de um gesto
// do usuário ou logo após o login (o navegador pode ignorar o pedido
// se for feito sem interação).
export async function solicitarPermissaoPush(uid) {
  if (!uid) return { sucesso: false, motivo: 'Usuário não autenticado.' }

  const messaging = await obterMessaging()
  if (!messaging) {
    return { sucesso: false, motivo: 'Este navegador não suporta notificações push.' }
  }
  if (!CHAVE_VAPID) {
    return { sucesso: false, motivo: 'Chave VAPID não configurada (VITE_FIREBASE_VAPID_KEY).' }
  }

  try {
    const permissao = await Notification.requestPermission()
    if (permissao !== 'granted') {
      return { sucesso: false, motivo: 'Permissão de notificações negada.' }
    }

    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js')
    const token = await getToken(messaging, {
      vapidKey: CHAVE_VAPID,
      serviceWorkerRegistration: registration,
    })
    if (!token) {
      return { sucesso: false, motivo: 'Não foi possível obter o token de push.' }
    }

    await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(token) })
    return { sucesso: true, token }
  } catch (err) {
    console.error('Erro ao ativar notificações push:', err)
    return { sucesso: false, motivo: 'Não foi possível ativar as notificações push.' }
  }
}

// Escuta mensagens recebidas com o app aberto (em primeiro plano).
// O callback recebe o payload do FCM; quem chama decide o que fazer
// com ele (ex.: mostrar um toast). Devolve a função de unsubscribe.
export function escutarMensagensEmPrimeiroPlano(callback) {
  if (typeof callback !== 'function') return () => {}
  let parar = () => {}
  obterMessaging().then((messaging) => {
    if (!messaging) return
    parar = onMessage(messaging, (payload) => {
      callback(payload)
    })
  })
  return () => parar()
}

// Remove o token deste dispositivo do perfil do usuário (ex.: logout
// ou "desativar notificações"). Nunca lança erro.
export async function removerTokenPush(uid) {
  if (!uid) return false
  try {
    const messaging = await obterMessaging()
    if (!messaging) return false
    const token = await getToken(messaging, { vapidKey: CHAVE_VAPID }).catch(() => null)
    await deleteToken(messaging).catch(() => {})
    if (token) {
      await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayRemove(token) })
    }
    return true
  } catch (err) {
    console.error('Erro ao remover token de push:', err)
    return false
  }
}

// ---------------------------------------------------------------------------
// O que falta para o push funcionar de ponta a ponta (fora desta rodada):
//
// 1. Chave VAPID: no Firebase Console > Configurações do projeto >
//    Cloud Messaging, gerar o "Par de chaves" (Web Push) e colocar no
//    .env do projeto e da Vercel:
//      VITE_FIREBASE_VAPID_KEY=<chave pública gerada>
//    Sem ela, solicitarPermissaoPush() devolve sucesso: false com o
//    motivo correspondente e nada quebra.
//
// 2. Emissor das mensagens: o FCM não envia nada sozinho. É preciso
//    um emissor com a chave do servidor — o caminho recomendado é uma
//    Cloud Function (Firebase Functions) disparada por gatilhos do
//    Firestore, por exemplo:
//      - onDocumentCreated('solicitacoes_amizade/{id}') → envia para
//        os fcmTokens do usuário destino;
//      - onDocumentCreated('users/{uid}/notificacoes/{id}') → envia
//        para os fcmTokens do próprio uid (espelha a central no push).
//    Alternativa sem Functions: o Admin SDK num pequeno backend.
//    O Firebase Console também permite enviar mensagens de teste
//    manuais para um token (Cloud Messaging > "Enviar mensagem").
//
// 3. Regras do Firestore: permitir que o próprio usuário escreva
//    `fcmTokens` no próprio documento (o campo já existe no padrão
//    users/{uid} usado pelo app).
//
// 4. iOS: push web no iOS só funciona para apps instalados na tela
//    de início (PWA, iOS 16.4+); no Safari comum, suportaPush()
//    devolve false e o app segue só com a central interna.
// ---------------------------------------------------------------------------
