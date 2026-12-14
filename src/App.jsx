import { useState, useEffect, useCallback, lazy, Suspense, useRef } from 'react';
import { onAuthStateChanged, signInAnonymously, signOut } from 'firebase/auth';
import { auth } from './firebase';

import HomeScreen from './screens/HomeScreen';
// Auth e Perfil também sob demanda: quem já está logado (a maioria das
// aberturas) não baixa a tela de login, e o Perfil só carrega ao tocar
// na aba — a pré-carga em tempo ocioso abaixo evita espera nesse toque.
const AuthScreen = lazy(() => import('./screens/AuthScreen'));
const PerfilScreen = lazy(() => import('./screens/PerfilScreen'));
// Telas menos usadas no primeiro acesso: carregadas sob demanda para
// não inflar o bundle inicial. Só a Home continua imediata.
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
import BannerOffline from './components/BannerOffline';
import CentroNotificacoes from './components/CentroNotificacoes';
import { PopupConviteDuelo } from './components/ModalDuelo';
import Tutorial from './components/Tutorial';
import { useToast } from './context/ToastContext';
import { isAdminUid } from './lib/constants';
import { guardarRefConviteDaUrl, resolverUidPorNickname } from './utils/convites';

// Perfil compartilhável (Função 5): lê o nickname da rota pública —
// /perfil/<nickname> ou ?perfil=<nickname> — para o modo visitante.
function lerNicknamePerfilDaUrl() {
  try {
    const caminho = window.location.pathname || ''
    if (caminho.startsWith('/perfil/')) {
      const nick = decodeURIComponent(caminho.slice('/perfil/'.length).split('/')[0] || '')
        .replace(/@/g, '').trim().toLowerCase()
      if (nick) return nick
    }
    const params = new URLSearchParams(window.location.search)
    const nick = (params.get('perfil') || '').replace(/@/g, '').trim().toLowerCase()
    return nick || null
  } catch {
    return null
  }
}

// Abas oferecidas pelo BottomNav + telas internas (amigos, clãs, chat etc.,
// alcançadas por navegação interna a partir do Perfil e das telas de clãs)
const ABAS_VALIDAS = ['home', 'treinos', 'ranking', 'perfil', 'perfil-publico', 'amigos', 'grupos', 'chat', 'assistente', 'calendario', 'fotos', 'metas', 'evolucao', 'conquistas', 'desafios', 'recordes', 'duelos', 'loja', 'convite', 'admin'];

// Tela interna -> aba-mãe do BottomNav, para alguma aba ficar ativa
// mesmo em telas que não têm botão próprio no menu inferior (ex.:
// loja, alcançada a partir do Perfil, acende "Perfil"). Não muda
// rotas. O Ranking TEM botão próprio, então acende ele mesmo. O chat
// não está no mapa: resolve pelo contexto (grupo -> "Clãs",
// privado -> "Amigos") no <BottomNav> abaixo.
const ABA_PARA_BOTTOM_NAV = {
  home: 'home',
  treinos: 'treinos',
  evolucao: 'evolucao',
  amigos: 'amigos',
  grupos: 'grupos',
  perfil: 'perfil',
  'perfil-publico': 'perfil',
  ranking: 'ranking',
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
  // Rota pública /perfil/<nick> (Função 5): nickname da URL (fixo por
  // carregamento), uid resolvido e estado da resolução.
  const [perfilNick] = useState(lerNicknamePerfilDaUrl);
  const [perfilUid, setPerfilUid] = useState(null);
  const [perfilStatus, setPerfilStatus] = useState(perfilNick ? 'carregando' : null);
  // Link de redefinição de senha (?mode=resetPassword&oobCode=...):
  // a AuthScreen trata o código mesmo se já houver sessão ativa —
  // sem isso, quem abre o link logado caía na Home e o código era
  // ignorado.
  const [resetSenhaNaUrl] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('mode') === 'resetPassword' && Boolean(params.get('oobCode'));
    } catch {
      return false;
    }
  });
  const perfilAnonimoTentadoRef = useRef(false);
  const perfilNavegadoRef = useRef(false);

  // Convite com recompensa (Função 4): ao carregar, lê `?ref=` da URL e
  // guarda em localStorage — precisa sobreviver ao cadastro e à
  // verificação de e-mail (o perfil só é criado depois).
  useEffect(() => {
    guardarRefConviteDaUrl()
  }, [])

  // Login sempre cai na Home: ao entrar (ou trocar de conta, ou
  // sair), a aba volta para 'home' — antes a aba ativa da sessão
  // anterior persistia e o login caía na última tela aberta.
  // Exceção: a rota pública /perfil/<nick>, que navega sozinha para
  // o perfil público logo depois (efeito abaixo).
  const uidAnteriorRef = useRef(undefined);
  useEffect(() => {
    const uidAtual = user && !user.isAnonymous ? user.uid : null;
    if (uidAnteriorRef.current !== undefined && uidAnteriorRef.current !== uidAtual) {
      setAbaAtiva('home');
      setNavContext(null);
    }
    uidAnteriorRef.current = uidAtual;
  }, [user]);

  useEffect(() => {
    // Escuta mudanças de sessão em tempo real
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Pré-carga em tempo ocioso das telas das abas principais: depois que
  // a Home já abriu e o celular está livre, baixa os chunks de Perfil,
  // Evolução, Treino, Ranking, Amigos e Clãs para o toque na aba ser
  // instantâneo (sem competir com o carregamento inicial).
  useEffect(() => {
    if (!user || user.isAnonymous) return undefined;
    const preCarregar = () => {
      import('./screens/PerfilScreen');
      import('./screens/EvolucaoScreen');
      import('./screens/TreinoScreen');
      import('./screens/RankingScreen');
      import('./screens/AmigosScreen');
      import('./screens/GruposScreen');
    };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(preCarregar, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(preCarregar, 2500);
    return () => window.clearTimeout(id);
  }, [user]);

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

  // Rota pública /perfil/<nick> (Função 5).
  // - Usuário real logado: resolve nickname→uid e navega para o perfil
  //   público normal (com BottomNav e sino).
  // - Sessão anônima: resolve e exibe no shell mínimo de visitante.
  // - Sem usuário: tenta signInAnonymously SÓ para esta rota, para o
  //   get no Firestore funcionar (a regra exige isAuth()). Se o login
  //   anônimo falhar (não habilitado no console), mostra mensagem
  //   amigável — o fluxo normal de login não é afetado.
  useEffect(() => {
    if (!perfilNick || loading) return
    if (user && !user.isAnonymous) {
      if (perfilNavegadoRef.current) return
      perfilNavegadoRef.current = true
      resolverUidPorNickname(perfilNick).then((uidResolvido) => {
        if (uidResolvido) {
          setPerfilUid(uidResolvido)
          setPerfilStatus('ok')
          handleNavigate('perfil-publico', { id: uidResolvido, origem: 'home' })
        } else {
          setPerfilStatus('nao-encontrado')
        }
      })
      return
    }
    if (user && user.isAnonymous) {
      if (perfilStatus !== 'carregando') return
      resolverUidPorNickname(perfilNick).then((uidResolvido) => {
        if (uidResolvido) {
          setPerfilUid(uidResolvido)
          setPerfilStatus('ok')
        } else {
          setPerfilStatus('nao-encontrado')
        }
      })
      return
    }
    if (!user && !perfilAnonimoTentadoRef.current) {
      perfilAnonimoTentadoRef.current = true
      signInAnonymously(auth).catch(() => setPerfilStatus('anonimo-falhou'))
    }
  }, [user, perfilNick, loading, perfilStatus, handleNavigate]);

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

  if (resetSenhaNaUrl) {
    return (
      <Suspense fallback={<p className="animate-pulse text-lg font-bold text-center py-8">A carregar Gym Wars...</p>}>
        <AuthScreen />
      </Suspense>
    );
  }

  // Rota pública /perfil/<nick> (Função 5): shell mínimo de visitante —
  // sem BottomNav e sem sino de notificações. Os estados de erro têm
  // mensagem amigável e botão para entrar no app.
  if (perfilNick && perfilStatus === 'nao-encontrado') {
    return (
      <div className="min-h-screen bg-darkBg text-white">
        <header className="max-w-md mx-auto p-4 pb-0">
          <span className="font-black text-lg text-white flex items-center gap-2">
            <i className="fa-solid fa-house text-brand text-sm"></i> Gym Wars
          </span>
        </header>
        <main className="max-w-md mx-auto p-4">
          <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-2">
            <i className="fa-solid fa-user-slash text-3xl text-gray-600"></i>
            <p className="text-sm text-gray-400 font-bold">Perfil não encontrado.</p>
            <p className="text-xs text-gray-500">Confira o link — o nickname pode ter mudado.</p>
            {user && !user.isAnonymous ? (
              <button
                onClick={() => handleNavigate('home')}
                className="mt-2 bg-brand text-black font-bold px-4 py-2.5 rounded-xl text-xs hover:opacity-90"
              >
                Voltar ao início
              </button>
            ) : (
              <button
                onClick={async () => {
                  try { await signOut(auth) } catch { /* sem sessão para encerrar */ }
                  window.location.href = '/'
                }}
                className="mt-2 bg-brand text-black font-bold px-4 py-2.5 rounded-xl text-xs hover:opacity-90"
              >
                Entrar no app
              </button>
            )}
          </div>
        </main>
      </div>
    )
  }

  if (perfilNick && perfilStatus === 'anonimo-falhou') {
    return (
      <div className="min-h-screen bg-darkBg text-white">
        <header className="max-w-md mx-auto p-4 pb-0">
          <span className="font-black text-lg text-white flex items-center gap-2">
            <i className="fa-solid fa-house text-brand text-sm"></i> Gym Wars
          </span>
        </header>
        <main className="max-w-md mx-auto p-4">
          <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-2">
            <i className="fa-solid fa-user-slash text-3xl text-gray-600"></i>
            <p className="text-sm text-gray-400 font-bold">Não foi possível abrir o perfil sem entrar.</p>
            <p className="text-xs text-gray-500">Faça login no Gym Wars para ver este perfil.</p>
            <button
              onClick={() => { window.location.href = '/' }}
              className="mt-2 bg-brand text-black font-bold px-4 py-2.5 rounded-xl text-xs hover:opacity-90"
            >
              Entrar no app
            </button>
          </div>
        </main>
      </div>
    )
  }

  if (perfilNick && perfilStatus === 'ok' && perfilUid && user?.isAnonymous) {
    return (
      <div className="min-h-screen bg-darkBg text-white">
        <header className="max-w-md mx-auto p-4 pb-0">
          <span className="font-black text-lg text-white flex items-center gap-2">
            <i className="fa-solid fa-house text-brand text-sm"></i> Gym Wars
          </span>
        </header>
        <main className="max-w-md mx-auto p-4">
          <Suspense fallback={<p className="animate-pulse text-lg font-bold text-center py-8">A carregar Gym Wars...</p>}>
            <PerfilPublicoScreen onNavigate={handleNavigate} context={{ id: perfilUid, visitante: true, origem: 'home' }} />
          </Suspense>
        </main>
      </div>
    )
  }

  if (perfilNick && perfilStatus === 'carregando') {
    return (
      <div className="min-h-screen bg-darkBg text-white pb-20">
        <main className="max-w-md mx-auto p-4" aria-label="A carregar Gym Wars...">
          <div className="h-40 rounded-2xl bg-gray-800/70 animate-pulse" />
          <div className="h-24 rounded-2xl bg-gray-800/70 animate-pulse mt-4" />
        </main>
      </div>
    )
  }

  // Se o utilizador não estiver logado, exibe a tela de login/registo
  if (!user) {
    return (
      <>
        <BannerOffline />
        <Suspense fallback={<p className="animate-pulse text-lg font-bold text-center py-8">A carregar Gym Wars...</p>}>
          <AuthScreen />
        </Suspense>
      </>
    );
  }

  // Se estiver logado, exibe a tela principal com a barra de navegação
  return (
    <div className="min-h-screen bg-darkBg text-white pb-20">
      <BannerOffline />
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

      {/* Pop-up de convite de duelo recebido (aceitar/recusar) */}
      <PopupConviteDuelo />

      {/* Barra de menu fixa na parte inferior */}
      <BottomNav abaAtiva={abaAtiva === 'chat' ? (navContext?.tipo === 'grupo' ? 'grupos' : 'amigos') : (ABA_PARA_BOTTOM_NAV[abaAtiva] || 'home')} onNavigate={handleNavigate} />
    </div>
  );
}
