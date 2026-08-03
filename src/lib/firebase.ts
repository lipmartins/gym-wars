import { initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, browserLocalPersistence, inMemoryPersistence, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyDGxmBw56zi7qBIAaSTHqWuG7QuvFbL_54",
  authDomain: "gym-wars-71b27.firebaseapp.com",
  projectId: "gym-wars-71b27",
  storageBucket: "gym-wars-71b27.firebasestorage.app",
  messagingSenderId: "975648055135",
  appId: "1:975648055135:web:ba889a385a4feaf0b2e0ea",
  measurementId: "G-NT20BGJGBK"
};

const app = initializeApp(firebaseConfig);

// Inicializa o Auth lidando de forma segura com o bloqueio de sessionStorage nos navegadores móveis
let auth;
try {
  auth = initializeAuth(app, {
    persistence: [browserLocalPersistence, inMemoryPersistence]
  });
} catch (e) {
  auth = getAuth(app);
}

export { auth };
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app);
export const storage = getStorage(app);
export const supabase = null; // Evita erros de referência
