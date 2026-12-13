import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'

// A chave de API web do Firebase vem SOMENTE da variável de ambiente
// (arquivo .env no desenvolvimento, variáveis do projeto no Vercel).
// Não há mais valor fixo no código: se a variável não estiver
// configurada, o app avisa no console (sem expor nenhum valor) e o
// Firebase não consegue autenticar — verifique o .env / o Vercel.
const apiKeyFirebase = import.meta.env.VITE_FIREBASE_API_KEY
if (!apiKeyFirebase) {
  console.error(
    'Firebase: a variável VITE_FIREBASE_API_KEY não está configurada. ' +
    'Verifique o arquivo .env (desenvolvimento) ou as variáveis de ambiente do projeto no Vercel.'
  )
}

const firebaseConfig = {
  apiKey: apiKeyFirebase || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'gym-wars-71b27.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'gym-wars-71b27',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'gym-wars-71b27.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '975648055135',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:975648055135:web:ba889a385a4feaf0b2e0ea',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-NT20BGJGBK',
}

// Garante que o initializeApp só corre se não existir uma instância criada
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig)

// App Check (reCAPTCHA Enterprise): amarra as chamadas ao Firestore/Auth
// ao app/site legítimo. O app já está registrado no console do Firebase
// (GymWars-web, provedor Fraud Defense) e a exigência (enforcement) está
// DESATIVADA — o App Check só gera o token e o envia junto; nada é
// bloqueado por falta dele. Se a chave não estiver configurada, o App
// Check simplesmente não é inicializado e o app funciona normalmente —
// nunca quebre o app por falta da chave.
//
// IMPORTANTE: a chave registrada no Firebase é reCAPTCHA ENTERPRISE, por
// isso o provedor tem que ser ReCaptchaEnterpriseProvider. O
// ReCaptchaV3Provider (usado antes) é para chaves v3 comuns: com a chave
// Enterprise ele não consegue gerar o token, o que deixava o primeiro
// acesso ao Firestore lento/travado (login do Google preso em
// "Carregando..." e tela preta na abertura).
const siteKeyRecaptcha = import.meta.env.VITE_RECAPTCHA_SITE_KEY
if (siteKeyRecaptcha) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKeyRecaptcha),
      isTokenAutoRefreshEnabled: true,
    })
  } catch (err) {
    console.warn(
      'App Check não pôde ser inicializado; o app continua sem ele.',
      err
    )
  }
} else {
  console.warn(
    'App Check desativado: a variável VITE_RECAPTCHA_SITE_KEY não está ' +
    'configurada. Configure-a no .env (desenvolvimento) e no Vercel ' +
    '(Production e Preview) para ligar o App Check.'
  )
}

export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
// Cache local persistente (IndexedDB): ao reabrir o app, perfil, amigos,
// ranking e feed aparecem na hora a partir do aparelho e sincronizam em
// segundo plano, em vez de cada tela esperar a rede. Os listeners
// continuam recebendo as atualizações normalmente. Se o navegador não
// suportar (ex.: aba privada antiga), cai para o cache em memória.
let db
try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  })
} catch (err) {
  console.warn('Cache persistente do Firestore indisponível; usando memória.', err)
  db = getFirestore(app)
}
export { db }
// Storage NÃO é importado aqui: ele só é usado ao enviar/apagar foto
// (photoStorage/evolucao fazem import dinâmico), então o SDK dele fica
// fora do bundle de abertura. Idem Messaging (pushNotificacoes).

export default app
