import { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';

import AuthScreen from './screens/AuthScreen';
import HomeScreen from './screens/HomeScreen';
import BottomNav from './components/BottomNav';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState('home');

  useEffect(() => {
    // Escuta mudanças de sessão em tempo real
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Mostra um indicador de carregamento enquanto o Firebase valida o token
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-900 text-white">
        <p className="animate-pulse text-lg font-bold">A carregar Gym Wars...</p>
      </div>
    );
  }

  // Se o utilizador não estiver logado, exibe a tela de login/registo
  if (!user) {
    return <AuthScreen />;
  }

  // Se estiver logado, exibe a tela principal com a barra de navegação
  return (
    <div className="min-h-screen bg-[#0d1117] text-white pb-20">
      <main className="max-w-md mx-auto p-4">
        {abaAtiva === 'home' && <HomeScreen onNavigate={setAbaAtiva} />}
        {/* Adicione as outras telas conforme forem criadas */}
      </main>

      {/* Barra de menu fixa na parte inferior */}
      <BottomNav abaAtiva={abaAtiva} onNavigate={setAbaAtiva} />
    </div>
  );
}
