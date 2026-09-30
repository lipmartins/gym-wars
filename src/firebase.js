import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

const firebaseConfig = {
  apiKey: 'AIzaSyDGxmBw56zi7qBIAaSTHqWuG7QuvFbL_54',
  authDomain: 'gym-wars-71b27.firebaseapp.com',
  projectId: 'gym-wars-71b27',
  storageBucket: 'gym-wars-71b27.appspot.com',
  messagingSenderId: '975648055135',
  appId: '1:975648055135:web:ba889a385a4feaf0b2e0ea',
  measurementId: 'G-NT20BGJGBK',
}

// Verifica se já existe uma instância iniciada. Se existir, reutiliza; se não, cria.
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp()

export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
export const db = getFirestore(app)
export const storage = getStorage(app)

