import { useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';

export function useProfileSubscription() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    // Escuta alterações em tempo real no documento do Firestore do usuário
    const userRef = doc(db, 'users', user.uid);
    const unsubscribe = onSnapshot(userRef, (docSnap) => {
      if (docSnap.exists()) {
        console.log("Perfil atualizado em tempo real:", docSnap.data());
      }
    }, (error) => {
      console.error("Erro na escuta do perfil:", error);
    });

    return () => unsubscribe();
  }, [user]);
}
