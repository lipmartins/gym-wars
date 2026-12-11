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
const ConviteScreen = lazy(() => import('./screens/ConviteScreen'));
const AdminScreen = lazy(() => import('./screens/AdminScreen'));
import BottomNav from './components/BottomNav';
import CentroNotificacoes from './components/CentroNotificacoes';
import Tutorial from './components/Tutorial';
import { useToast } from './context/ToastContext';
import { isAdminUid } from './lib/constants';
import { guardarRefConviteDaUrl } from './utils/convites';

// Abas oferecidas pelo BottomNav + telas internas (amigos, clãs, chat etc.,
// alcançadas por navegação interna a partir do Perfil e das telas de clãs)
const ABAS_VALIDAS = ['home', 'treinos', 'ranking', 'perfil', 'perfil-publico', 'amigos', 'grupos', 'chat', 'assistente', 'calendario', 'fotos', 'metas', 'evolucao', 'conquistas', 'desafios', 'recordes', 'duelos', 'loja', 'convite', 'admin'];

// Tela interna -> aba-mãe do BottomNav, para alguma aba ficar ativa
// mesmo em telas que não têm botão próprio no menu inferior (ex.:
// chat de grupo acende "Clãs"; ranking e loja, alcançados a partir
// do Perfil, acendem "Perfil"). Não muda rotas.
const ABA_PARA_BOTTOM_NAV = {
  home: 'home',
  treinos: 'treinos',
  evolucao: 'evolucao',
  amigos: 'amigos',
  grupos: 'grupos',
  chat: 'grupos',
  perfil: 'perfil',
  'perfil-publico': 'perfil',
  ranking: 'perfil',
  loja: 'perfil',
  admin: 'perfil',
  assistente: 'perfil',
  calendario: 'perfil',
  fotos: 'perfil',
  metas: 'perfil',
  conquistas: 'perfil',
  desafios: 'perfil',
  recordes: 'perfil',
  duelos: 'perfil',
  convite: 'perfil',
};

export default function App() {
  const { showToast } = useToast();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState('home');
  // Contexto extra de navegação (ex.: onNavigate('chat', { chatId, tipo }))
  const [navContext, setNavContext] = useState(null);

  // Convite com recompensa (Função 4): ao carregar, lê `?ref=` da URL e
  // guarda em localStorage — precisa sobreviver ao cadastro e à
  // verificação de e-mail (o perfil só é criado depois).
  useEffect(() => {
    guardarRefConviteDaUrl()
  }, [])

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
    // O guarda de segurança não muda; só há feedback ao usuário.
    if (aba === 'admin' && !isAdminUid(user?.uid)) {
      setAbaAtiva('home');
      setNavContext(null);
      showToast('Página não encontrada, voltamos ao Início', 'info');
      return;
    }
    if (!ABAS_VALIDAS.includes(aba)) {
      setAbaAtiva('home');
      setNavContext(null);
      showToast('Página não encontrada, voltamos ao Início', 'info');
      return;
    }
    setAbaAtiva(aba);
    setNavContext(contexto);
  }, [user?.uid, showToast]);

  // Skeleton simples da Home enquanto o Firebase valida o token:
  // evita a tela em branco/pulsando no primeiro acesso.
  if (loading) {
    return (
      <div className="min-h-screen bg-darkBg text-white pb-20">
        <header className="max-w-md mx-auto p-4 pb-0 flex items-center justify-between">
          <div className="h-6 w-32 rounded-lg bg-gray-800 animate-pulse" />
          <div className="h-8 w-8 rounded-full bg-gray-800 animate-pulse" />
        </header>
        <main className="max-w-md mx-auto p-4 space-y-4" aria-label="A carregar Gym Wars...">
          <div className="h-40 rounded-2xl bg-gray-800/70 animate-pulse" />
          <div className="grid grid-cols-3 gap-2">
            <div className="h-20 rounded-xl bg-gray-800/70 animate-pulse" />
            <div className="h-20 rounded-xl bg-gray-800/70 animate-pulse" />
            <div className="h-20 rounded-xl bg-gray-800/70 animate-pulse" />
          </div>
          <div className="h-24 rounded-2xl bg-gray-800/70 animate-pulse" />
          <div className="h-24 rounded-2xl bg-gray-800/70 animate-pulse" />
        </main>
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
          {abaAtiva === 'convite' && <ConviteScreen onNavigate={handleNavigate} context={navContext} />}
          {abaAtiva === 'admin' && <AdminScreen onNavigate={handleNavigate} />}
        </Suspense>
      </main>

      {/* Tutorial de primeiro acesso (só aparece no primeiro login) */}
      <Tutorial />

      {/* Barra de menu fixa na parte inferior */}
      <BottomNav abaAtiva={ABA_PARA_BOTTOM_NAV[abaAtiva] || 'home'} onNavigate={handleNavigate} />
    </div>
  );
}
