import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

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

export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
export const db = getFirestore(app)
export const storage = getStorage(app)

export default app
