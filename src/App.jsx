import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';

import AuthScreen from './screens/AuthScreen';
import HomeScreen from './screens/HomeScreen';
import PerfilScreen from './screens/PerfilScreen';
// Telas menos usadas no primeiro acesso: carregadas sob demanda para
// não inflar o bundle inicial. Home/Perfil/Auth continuam imediatas.
const TreinoScreen = lazy(() => import('./screens/TreinoScreen'));
const RankingScreen = lazy(() => import('./screens/RankingScreen'));
const PerfilPublicoScreen = lazy(() => import('./screens/PerfilPublicoScreen'));
const AmigosScreen = lazy(() => import('./screens/AmigosScreen'));
const GruposScreen = lazy(() => import('./screens/GruposScreen'));
const ChatScreen = lazy(() => import('./screens/ChatScreen'));
const AssistenteScreen = lazy(() => import('./screens/AssistenteScreen'));
const CalendarioScreen = lazy(() => import('./screens/CalendarioScreen'));
const FotosScreen = lazy(() => import('./screens/FotosScreen'));
const MetasScreen = lazy(() => import('./screens/MetasScreen'));
const EvolucaoScreen = lazy(() => import('./screens/EvolucaoScreen'));
const ConquistasScreen = lazy(() => import('./screens/ConquistasScreen'));
const DesafiosScreen = lazy(() => import('./screens/DesafiosScreen'));
const RecordesScreen = lazy(() => import('./screens/RecordesScreen'));
const DuelosScreen = lazy(() => import('./screens/DuelosScreen'));
const LojaScreen = lazy(() => import('./screens/LojaScreen'));
const AdminScreen = lazy(() => import('./screens/AdminScreen'));
import BottomNav from './components/BottomNav';
import CentroNotificacoes from './components/CentroNotificacoes';
import Tutorial from './components/Tutorial';
import { isAdminUid } from './lib/constants';

// Abas oferecidas pelo BottomNav + telas internas (amigos, clãs, chat etc.,
// alcançadas por navegação interna a partir do Perfil e das telas de clãs)
const ABAS_VALIDAS = ['home', 'treinos', 'ranking', 'perfil', 'perfil-publico', 'amigos', 'grupos', 'chat', 'assistente', 'calendario', 'fotos', 'metas', 'evolucao', 'conquistas', 'desafios', 'recordes', 'duelos', 'loja', 'admin'];

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState('home');
  // Contexto extra de navegação (ex.: onNavigate('chat', { chatId, tipo }))
  const [navContext, setNavContext] = useState(null);

  useEffect(() => {
    // Escuta mudanças de sessão em tempo real
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Navegação central: aceita tanto onNavigate(aba) — como o BottomNav
  // chama — quanto onNavigate(aba, contexto), como Amigos/Grupos/Chat
  // chamam. Abas desconhecidas caem para 'home' para o <main> nunca
  // ficar vazio.
  const handleNavigate = useCallback((aba, contexto = null) => {
    // Painel do admin: só o dono do app entra. Qualquer outro usuário que
    // tente navegar para 'admin' (mesmo chamando onNavigate direto) cai
    // para 'home' — a tela em si também se recusa a buscar/exibir dados.
    if (aba === 'admin' && !isAdminUid(user?.uid)) {
      setAbaAtiva('home');
      setNavContext(null);
      return;
    }
    setAbaAtiva(ABAS_VALIDAS.includes(aba) ? aba : 'home');
    setNavContext(contexto);
  }, [user?.uid]);

  // Mostra um indicador de carregamento enquanto o Firebase valida o token
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-darkBg text-white">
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
    <div className="min-h-screen bg-darkBg text-white pb-20">
      {/* Topo: título (toque para voltar ao Início) + central de notificações */}
      <header className="max-w-md mx-auto p-4 pb-0 flex items-center justify-between">
        <button
          type="button"
          onClick={() => handleNavigate('home')}
          title="Início"
          className="font-black text-lg text-white flex items-center gap-2 hover:text-brand transition-colors cursor-pointer"
        >
          <i className="fa-solid fa-house text-brand text-sm"></i> Gym Wars
        </button>
        <CentroNotificacoes onNavigate={handleNavigate} />
      </header>
      <main className="max-w-md mx-auto p-4">
        <Suspense fallback={<p className="animate-pulse text-lg font-bold text-center py-8">A carregar Gym Wars...</p>}>
          {abaAtiva === 'home' && <HomeScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'treinos' && <TreinoScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'ranking' && <RankingScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'perfil' && <PerfilScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'perfil-publico' && <PerfilPublicoScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'amigos' && <AmigosScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'grupos' && <GruposScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'chat' && <ChatScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'assistente' && <AssistenteScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'calendario' && <CalendarioScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'fotos' && <FotosScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'metas' && <MetasScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'evolucao' && <EvolucaoScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'conquistas' && <ConquistasScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'desafios' && <DesafiosScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'recordes' && <RecordesScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'duelos' && <DuelosScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'loja' && <LojaScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'admin' && <AdminScreen onNavigate={handleNavigate} />}
        </Suspense>
      </main>

      {/* Tutorial de primeiro acesso (só aparece no primeiro login) */}
      <Tutorial />

      {/* Barra de menu fixa na parte inferior */}
      <BottomNav abaAtiva={abaAtiva} onNavigate={handleNavigate} />
    </div>
  );
}
