import app, { db } from '../firebase'
// firebase/messaging entra por import dinâmico em obterMessaging():
// o AuthContext importa este módulo (migração de tokens no login) e
// quem só abre o app não deve baixar/parsear o SDK de push.
import { doc, getDoc, setDoc, deleteDoc, deleteField, writeBatch } from 'firebase/firestore'

// Push via Firebase Cloud Messaging (FCM) — preparação.
//
// O que este módulo FAZ (tudo opcional e sem risco ao build):
//   - verifica se o navegador suporta push (isSupported);
//   - pede permissão de notificações ao usuário;
//   - registra o service worker `public/firebase-messaging-sw.js`;
//   - obtém o token FCM e o salva na subcoleção privada
//     `users/{uid}/fcmTokens` (só o dono lê — ver regras do Firestore);
//   - escuta mensagens com o app aberto (onMessage).
//   - migra tokens antigos do campo público `users/{uid}.fcmTokens`
//     para a subcoleção (migrarTokensPushAntigos, chamada no login).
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

let _messaging = null
let _modMessaging = null
let _suporteVerificado = null

async function obterMessaging() {
  if (_messaging) return _messaging
  if (!_modMessaging) {
    _modMessaging = await import('firebase/messaging').catch(() => null)
    if (!_modMessaging) return null
  }
  if (_suporteVerificado === null) {
    _suporteVerificado = await _modMessaging.isSupported().catch(() => false)
  }
  if (!_suporteVerificado) return null
  try {
    _messaging = _modMessaging.getMessaging(app)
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
    const token = await _modMessaging.getToken(messaging, {
      vapidKey: CHAVE_VAPID,
      serviceWorkerRegistration: registration,
    })
    if (!token) {
      return { sucesso: false, motivo: 'Não foi possível obter o token de push.' }
    }

    // Token salvo na subcoleção privada do usuário (só o dono lê/escreve,
    // conforme as regras do Firestore). O id do documento é o próprio token:
    // tokens FCM não contêm "/" e têm no máximo algumas centenas de caracteres,
    // então o setDoc com merge é idempotente — salvar o mesmo token duas vezes
    // só sobrescreve, nunca duplica.
    await setDoc(doc(db, 'users', uid, 'fcmTokens', token), {
      token,
      criadoEm: new Date().toISOString(),
    }, { merge: true })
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
    parar = _modMessaging.onMessage(messaging, (payload) => {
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
    const token = await _modMessaging.getToken(messaging, { vapidKey: CHAVE_VAPID }).catch(() => null)
    await _modMessaging.deleteToken(messaging).catch(() => {})
    if (token) {
      await deleteDoc(doc(db, 'users', uid, 'fcmTokens', token)).catch(() => {})
    }
    return true
  } catch (err) {
    console.error('Erro ao remover token de push:', err)
    return false
  }
}

// Migra os tokens de push antigos do campo público `users/{uid}.fcmTokens`
// para a subcoleção privada `users/{uid}/fcmTokens` (só o dono lê).
// Chamada no login (AuthContext), em segundo plano, sem bloquear o acesso.
//
// Idempotente: se o campo antigo não existir ou já estiver vazio, não faz
// nada; se um token já estiver na subcoleção, o setDoc com merge só
// sobrescreve. Se a limpeza do campo antigo falhar depois de copiar os
// tokens, o próximo login tenta de novo (o campo continua preenchido).
// Nunca lança erro.
//
// Detalhe: o campo antigo é REMOVIDO com deleteField() (não lista
// vazia) — campo público de tokens não deve nem existir no documento.
export async function migrarTokensPushAntigos(uid, perfil = null) {
  if (!uid) return { sucesso: false, migrados: 0 }
  try {
    let dados = perfil
    if (!dados) {
      const snap = await getDoc(doc(db, 'users', uid))
      dados = snap.exists() ? snap.data() : null
    }
    const antigos = Array.isArray(dados?.fcmTokens)
      ? [...new Set(dados.fcmTokens.filter((t) => typeof t === 'string' && t.length > 0))]
      : []
    // Sem o campo, nada a migrar. Com o campo (mesmo vazio/inválido,
    // resíduo da limpeza antiga com []), remove o campo.
    if (!dados || !('fcmTokens' in dados)) return { sucesso: true, migrados: 0 }

    const agora = new Date().toISOString()
    const lote = writeBatch(db)
    for (const token of antigos) {
      lote.set(doc(db, 'users', uid, 'fcmTokens', token), { token, criadoEm: agora }, { merge: true })
    }
    lote.update(doc(db, 'users', uid), { fcmTokens: deleteField() })
    await lote.commit()
    return { sucesso: true, migrados: antigos.length }
  } catch (err) {
    console.error('Erro ao migrar tokens de push antigos:', err)
    return { sucesso: false, migrados: 0 }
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
//        os tokens da subcoleção `users/{destinoUid}/fcmTokens`;
//      - onDocumentCreated('users/{uid}/notificacoes/{id}') → envia
//        para os tokens da subcoleção `users/{uid}/fcmTokens` (espelha
//        a central no push).
//    Alternativa sem Functions: o Admin SDK num pequeno backend.
//    O Firebase Console também permite enviar mensagens de teste
//    manuais para um token (Cloud Messaging > "Enviar mensagem").
//
// 3. Regras do Firestore: os tokens ficam na subcoleção privada
//    `users/{uid}/fcmTokens`, que só o dono lê e escreve (ver
//    firestore.rules). O campo antigo `users/{uid}.fcmTokens` não é
//    mais usado — a migração (migrarTokensPushAntigos) o limpa no login.
//
// 4. iOS: push web no iOS só funciona para apps instalados na tela
//    de início (PWA, iOS 16.4+); no Safari comum, suportaPush()
//    devolve false e o app segue só com a central interna.
// ---------------------------------------------------------------------------
