// Service worker do Firebase Cloud Messaging (push em segundo plano).
//
// Este arquivo precisa ficar na raiz do site servido (public/), com o
// nome exato `firebase-messaging-sw.js`, porque é registrado por
// `src/utils/pushNotificacoes.js` com:
//   navigator.serviceWorker.register('/firebase-messaging-sw.js')
//
// Usa as builds "compat" do Firebase via CDN (mesma versão 10.14.1
// instalada no projeto — M-7, segurança 10 dez 2026: a 10.8.0 tinha a
// CVE-2024-11023, corrigida na 10.9.0; manter o CDN SEMPRE na mesma
// versão do package.json) porque service workers não passam pelo
// bundler do Vite. Não é importado por nenhum arquivo do app — por
// isso não afeta o build.
//
// A configuração abaixo usa os mesmos valores padrão de
// src/firebase.js (projeto gym-wars-71b27). Se as variáveis de
// ambiente do Firebase mudarem, atualize os dois arquivos juntos.
//
// DECISÃO (segurança, 9 dez 2026): a apiKey continua escrita neste
// arquivo de propósito. Este arquivo é estático — é servido como está
// e não passa pelo Vite, então não consegue ler variáveis de ambiente.
// A chave de API web do Firebase é um identificador público do projeto
// por design (não um segredo de servidor): o acesso de verdade é
// controlado pelas regras do Firestore/Storage. Removê-la daqui
// quebraria o push em segundo plano sem ganhar segurança.

/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js')

firebase.initializeApp({
  apiKey: 'AIzaSyDGxmBw56zi7qBIAaSTHqWuG7QuvFbL_54',
  authDomain: 'gym-wars-71b27.firebaseapp.com',
  projectId: 'gym-wars-71b27',
  storageBucket: 'gym-wars-71b27.appspot.com',
  messagingSenderId: '975648055135',
  appId: '1:975648055135:web:ba889a385a4feaf0b2e0ea',
})

const messaging = firebase.messaging()

// Mensagem recebida com o app fechado ou em segundo plano: mostra a
// notificação do sistema. O `data.rota` (quando enviado pelo emissor)
// abre a aba correspondente ao tocar na notificação.
messaging.onBackgroundMessage((payload) => {
  const notificacao = payload.notification || {}
  const titulo = notificacao.title || 'Gym Wars'
  const opcoes = {
    body: notificacao.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    data: {
      rota: (payload.data && payload.data.rota) || '',
      url: (payload.data && payload.data.url) || '/',
    },
  }
  self.registration.showNotification(titulo, opcoes)
})

// Tocar na notificação abre (ou foca) o app.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientes) => {
        for (const cliente of clientes) {
          if ('focus' in cliente) return cliente.focus()
        }
        if (self.clients.openWindow) return self.clients.openWindow(url)
        return undefined
      })
  )
})
