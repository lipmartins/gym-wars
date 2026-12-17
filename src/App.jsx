import { useState, useEffect, useCallback, lazy, Suspense, useRef } from 'react';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { auth } from './firebase';

import HomeScreen from './screens/HomeScreen';
import NaoEncontradaScreen from './screens/NaoEncontradaScreen';
// Auth e Perfil também sob demanda: quem já está logado (a maioria das
// aberturas) não baixa a tela de login, e o Perfil só carrega ao tocar
// na aba — a pré-carga em tempo ocioso abaixo evita espera nesse toque.

// Chunk lazy com uma nova tentativa: após um deploy, o PWA aberto pode
// pedir um chunk com hash antigo (404) e o React.lazy cacheia a
// rejeição — a aba ficava em "A carregar..." ou derrubava o app para
// a tela de erro até recarregar manualmente. Aqui tentamos de novo e,
// persistindo (versão nova no ar), recarregamos uma única vez.
function lazyComRetry(importar) {
  return lazy(() =>
    importar().catch(() =>
      importar().catch((erro) => {
        try {
          if (!sessionStorage.getItem('gymwars:reloadChunk')) {
            sessionStorage.setItem('gymwars:reloadChunk', '1')
            window.location.reload()
            return new Promise(() => {})
          }
        } catch { /* sem sessionStorage: propaga o erro */ }
        throw erro
      })
    )
  )
}

const AuthScreen = lazyComRetry(() => import('./screens/AuthScreen'));
const PerfilScreen = lazyComRetry(() => import('./screens/PerfilScreen'));
// Telas menos usadas no primeiro acesso: carregadas sob demanda para
// não inflar o bundle inicial. Só a Home continua imediata.
const TreinoScreen = lazyComRetry(() => import('./screens/TreinoScreen'));
const RankingScreen = lazyComRetry(() => import('./screens/RankingScreen'));
const PerfilPublicoScreen = lazyComRetry(() => import('./screens/PerfilPublicoScreen'));
const AmigosScreen = lazyComRetry(() => import('./screens/AmigosScreen'));
const ChatScreen = lazyComRetry(() => import('./screens/ChatScreen'));
const AssistenteScreen = lazyComRetry(() => import('./screens/AssistenteScreen'));
const CalendarioScreen = lazyComRetry(() => import('./screens/CalendarioScreen'));
const FotosScreen = lazyComRetry(() => import('./screens/FotosScreen'));
const MetasScreen = lazyComRetry(() => import('./screens/MetasScreen'));
const ConquistasScreen = lazyComRetry(() => import('./screens/ConquistasScreen'));
const DesafiosScreen = lazyComRetry(() => import('./screens/DesafiosScreen'));
const RecordesScreen = lazyComRetry(() => import('./screens/RecordesScreen'));
const DuelosScreen = lazyComRetry(() => import('./screens/DuelosScreen'));
const LojaScreen = lazyComRetry(() => import('./screens/LojaScreen'));
const ConviteScreen = lazyComRetry(() => import('./screens/ConviteScreen'));
const AdminScreen = lazyComRetry(() => import('./screens/AdminScreen'));
const DocumentoLegalScreen = lazyComRetry(() => import('./screens/DocumentoLegalScreen'));
import BottomNav from './components/BottomNav';
import BannerOffline from './components/BannerOffline';
// Extras do shell logado (sino de notificações, tutorial de primeiro
// acesso, pop-up de convite de duelo e oferta do lembrete de
// check-in): fora do bundle inicial e montados só em tempo ocioso,
// depois da primeira pintura (ver `extrasProntos` abaixo). Nenhum
// deles é necessário para a Home aparecer, e o sino ainda abre
// listener de notificações + sincronização derivada ao montar —
// trabalho que competia com a abertura no celular. O adiamento é de
// instantes: tutorial, oferta do lembrete e convite de duelo
// continuam aparecendo, só um pouco depois do login.
const CentroNotificacoes = lazyComRetry(() => import('./components/CentroNotificacoes'));
const PopupConviteDuelo = lazyComRetry(() =>
  import('./components/ModalDuelo').then((m) => ({ default: m.PopupConviteDuelo }))
)
const PopupResultadoDuelo = lazyComRetry(() =>
  import('./components/ModalDuelo').then((m) => ({ default: m.PopupResultadoDuelo }))
);
const ModalLembreteCheckin = lazyComRetry(() => import('./components/ModalLembreteCheckin'));
const Tutorial = lazyComRetry(() => import('./components/Tutorial'));
// Ícone do sino-placeholder enquanto o CentroNotificacoes não monta
// (mesmo tamanho/visual do botão real, para não deslocar o layout).
import { Bell, House, UserX } from 'lucide-react';
import { useToast } from './context/ToastContext';
import { isAdminUid } from './lib/constants';
import {
  analisarLocalizacao,
  analisarUrlAtual,
  construirCaminho,
  normalizarTela,
} from './lib/rotas';
import { guardarRefConviteDaUrl } from './utils/convites';
import { lerCacheAbertura, usuarioProvisorioDoCache } from './utils/cacheAbertura';

// Tela interna -> aba-mãe do BottomNav, para alguma aba ficar ativa
// mesmo em telas que não têm botão próprio no menu inferior (ex.:
// metas, alcançada a partir do Perfil, acende "Perfil"). Loja e
// Ranking têm botão próprio e acendem eles mesmos; a Evolução virou
// aba dentro do Treino, então acende "Treino", e os Clãs viraram aba
// dentro de Amigos, então acendem "Amigos". O chat (privado ou de
// clã) também acende "Amigos", onde as duas conversas moram.
const ABA_PARA_BOTTOM_NAV = {
  home: 'home',
  treinos: 'treinos',
  evolucao: 'treinos',
  amigos: 'amigos',
  grupos: 'amigos',
  perfil: 'perfil',
  'perfil-publico': 'perfil',
  ranking: 'ranking',
  loja: 'loja',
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

const CHAVE_LOGOUT_EXPLICITO = 'gymwars_logout_explicito';

function estadoHistoricoAtual() {
  try {
    const estado = window.history.state;
    return estado && typeof estado === 'object' ? estado : {};
  } catch {
    return {};
  }
}

function profundidadeAtual() {
  const profundidade = estadoHistoricoAtual().profundidade;
  return Number.isInteger(profundidade) && profundidade > 0 ? profundidade : 0;
}

// Rota inicial. Se a pessoa acabou de sair explicitamente e o App
// remontou depois do logout (telas de verificação/erro do
// AuthContext substituem o App), o destino antigo não é reaproveitado
// para a próxima conta: volta ao Início já na abertura. Só o `ref` do
// convite sobrevive: quem saiu da tela de confirmação para criar
// outra conta (e-mail digitado errado) não perde a indicação — o App
// guarda o ref ao montar e o perfil novo nasce com `indicadoPor`.
// Parâmetros de pagamento NÃO sobrevivem (são da conta anterior).
function rotaInicial() {
  try {
    if (window.sessionStorage.getItem(CHAVE_LOGOUT_EXPLICITO)) {
      window.sessionStorage.removeItem(CHAVE_LOGOUT_EXPLICITO);
      const ref = new URLSearchParams(window.location.search).get('ref');
      const busca = ref ? `?ref=${encodeURIComponent(ref)}` : '';
      window.history.replaceState(
        { gymWars: true, profundidade: 0, contexto: null },
        '',
        `/inicio${busca}`
      );
      return analisarLocalizacao('/inicio', busca);
    }
  } catch {
    // Sem sessionStorage, segue a rota da URL normalmente.
  }
  return analisarUrlAtual();
}

export default function App() {
  const { showToast } = useToast();
  // Com cache de abertura, a Home pinta na hora com o usuário
  // provisório e a sessão real substitui ao responder (sem cache,
  // comportamento de sempre: esqueleto até o Auth responder).
  const [cacheAbertura] = useState(() => lerCacheAbertura());
  const [user, setUser] = useState(() => usuarioProvisorioDoCache(cacheAbertura));
  const [loading, setLoading] = useState(() => !cacheAbertura);
  // A URL é a fonte da verdade da navegação: rota.tela é a tela atual
  // e rota.contexto carrega o mínimo para reabrir a mesma tela ao
  // atualizar a página (conversa do chat, aba de Amigos, origem do
  // perfil público etc.). Ver src/lib/rotas.js.
  const [rota, setRota] = useState(rotaInicial);
  const abaAtiva = rota.tela;
  const navContext = rota.contexto;
  const usuarioReal = user && !user.isAnonymous ? user : null;

  // Extras do shell (sino, tutorial, pop-ups) montam só depois da
  // primeira pintura, em tempo ocioso — ver efeito abaixo. Uma vez
  // prontos, ficam montados (inclusive em troca de conta: cada
  // componente já reage à troca de uid por conta própria).
  const [extrasProntos, setExtrasProntos] = useState(false);

  // Link de redefinição de senha (?mode=resetPassword&oobCode=...):
  // a AuthScreen trata o código mesmo se já houver sessão ativa —
  // sem isso, quem abre o link logado caía na Home e o código era
  // ignorado. O fluxo fica montado até concluir/cancelar e, depois
  // de entrar com a nova senha, a pessoa cai na rota que estava na
  // URL (destino preservado).
  const [resetSenhaPendente, setResetSenhaPendente] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('mode') === 'resetPassword' && Boolean(params.get('oobCode'));
    } catch {
      return false;
    }
  });
  const [mostrarAuthReset, setMostrarAuthReset] = useState(resetSenhaPendente);

  // Perfil público de visitante: falha ao entrar anonimamente para
  // ler o perfil (login anônimo desligado no console, rede etc.).
  const [perfilAnonimoFalhouNick, setPerfilAnonimoFalhouNick] = useState(null);
  const perfilAnonimoTentadoRef = useRef(null);

  const rotaRef = useRef(rota);
    // Boot bem-sucedido: libera um novo reload automático de chunk em
  // deploy futuro na mesma sessão (a flag só evita loop de reload).
  useEffect(() => {
    try { sessionStorage.removeItem('gymwars:reloadChunk') } catch { /* ignore */ }
  }, []);

useEffect(() => {
    rotaRef.current = rota;
  }, [rota]);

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

  // Pré-carga em tempo ocioso das telas das abas principais: depois que
  // a Home já abriu e o celular está livre, baixa os chunks de Perfil,
  // Loja, Treino e Ranking para o toque na aba ser instantâneo
  // (sem competir com o carregamento inicial). Amigos fica FORA de
  // propósito: a tela puxa a biblioteca de QR Code (e a aba Clãs, sob
  // demanda) e somaria ~75 KB competindo com a rede/CPU do
  // celular logo após a abertura (relato de lentidão em 14 dez 2026).
  // Em conexão lenta ou economia de dados, nenhuma pré-carga roda.
  useEffect(() => {
    if (!usuarioReal || usuarioReal.provisorio) return undefined;
    const conexao = navigator.connection;
    if (conexao?.saveData || /(^|-)2g$/.test(conexao?.effectiveType || '')) {
      return undefined;
    }
    const preCarregar = () => {
      import('./screens/PerfilScreen');
      import('./screens/RankingScreen');
      import('./screens/TreinoScreen');
      import('./screens/LojaScreen');
    };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(preCarregar, { timeout: 8000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(preCarregar, 6000);
    return () => window.clearTimeout(id);
  }, [usuarioReal]);

  // Monta os extras do shell (CentroNotificacoes, Tutorial,
  // PopupConviteDuelo, ModalLembreteCheckin) em tempo ocioso após o
  // login, com teto curto para nada ficar suprimido: no máximo
  // ~2,5s depois da primeira pintura o sino ganha o badge e os
  // pop-ups (tutorial de primeiro acesso, oferta única do lembrete,
  // convite de duelo) podem aparecer. Sem requestIdleCallback
  // (Safari antigo), um setTimeout curto faz o mesmo papel. Tocar no
  // sino-placeholder também antecipa a montagem (ver shellLogado).
  const uidReal = usuarioReal && !usuarioReal.provisorio ? usuarioReal.uid : null;
  useEffect(() => {
    if (!uidReal || extrasProntos) return undefined;
    const montar = () => setExtrasProntos(true);
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(montar, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(montar, 1200);
    return () => window.clearTimeout(id);
  }, [uidReal, extrasProntos]);

  // Aplica uma rota já analisada ao estado e ao histórico.
  const aplicarRota = useCallback((novaRota, { substituir = false, contexto = undefined } = {}) => {
    const contextoFinal = contexto !== undefined ? contexto : novaRota.contexto;
    const rotaFinal = { ...novaRota, contexto: contextoFinal };
    const urlAtual = `${window.location.pathname}${window.location.search}`;
    const hash = window.location.hash || '';

    if (substituir) {
      window.history.replaceState(
        {
          gymWars: true,
          profundidade: profundidadeAtual(),
          contexto: contextoFinal,
          rolagemY: 0,
        },
        '',
        `${novaRota.urlCanonica}${hash}`
      );
      if (rotaRef.current.tela !== novaRota.tela) window.scrollTo(0, 0);
    } else if (novaRota.urlCanonica !== urlAtual) {
      // Guarda a rolagem da tela atual para o Voltar restaurar.
      window.history.replaceState(
        {
          ...estadoHistoricoAtual(),
          gymWars: true,
          profundidade: profundidadeAtual(),
          contexto: rotaRef.current.contexto,
          rolagemY: window.scrollY,
        },
        '',
        urlAtual + hash
      );
      window.history.pushState(
        {
          gymWars: true,
          profundidade: profundidadeAtual() + 1,
          contexto: contextoFinal,
          rolagemY: 0,
        },
        '',
        novaRota.urlCanonica
      );
      window.scrollTo(0, 0);
    } else {
      // Mesma URL (ex.: tocar na aba já ativa ou reabrir a mesma
      // conversa): só atualiza o contexto guardado, sem empilhar
      // entrada duplicada no histórico.
      window.history.replaceState(
        {
          gymWars: true,
          profundidade: profundidadeAtual(),
          contexto: contextoFinal,
          rolagemY: window.scrollY,
        },
        '',
        urlAtual + hash
      );
    }
    setRota(rotaFinal);
    return rotaFinal;
  }, []);

  // Navegação central: aceita onNavigate(aba), onNavigate(aba, contexto)
  // e onNavigate(aba, contexto, { substituir: true }). Os nomes de tela
  // são os históricos; a URL sai do mapa em src/lib/rotas.js.
  const handleNavigate = useCallback((abaBruta, contexto = null, opcoes = {}) => {
    // Voltar de verdade (botão Voltar da tela): usa o histórico quando
    // há para onde voltar; num link direto, cai na tela de origem.
    if (abaBruta === '__voltar') {
      if (profundidadeAtual() > 0) {
        window.history.back();
        return;
      }
      const destino = normalizarTela(contexto?.fallback) || 'home';
      aplicarRota(analisarLocalizacao(construirCaminho(destino), ''), {
        substituir: true,
      });
      return;
    }

    const aba = normalizarTela(abaBruta);

    // Painel do admin: só o dono do app entra. Qualquer outro usuário
    // que tente navegar para 'admin' volta ao Início — a tela em si
    // também se recusa a buscar/exibir dados.
    if (aba === 'admin' && !isAdminUid(usuarioReal?.uid)) {
      aplicarRota(analisarLocalizacao('/inicio', ''), { substituir: true });
      showToast('Página não encontrada, voltamos ao Início', 'info');
      return;
    }

    if (!aba) {
      aplicarRota(analisarLocalizacao('/inicio', ''), {
        substituir: Boolean(opcoes?.substituir),
      });
      showToast('Página não encontrada, voltamos ao Início', 'info');
      return;
    }

    // Amigos sem contexto é a lista de amigos e Treino sem contexto é
    // a aba Treino (ex.: toque na aba inferior já estando em Clãs ou
    // Evolução): contexto explícito para a tela montada trocar de aba
    // interna junto com a URL.
    const contextoPedido =
      aba === 'amigos' && !contexto
        ? { abaAmigos: 'amigos' }
        : aba === 'treinos' && !contexto
          ? { abaTreino: 'treino' }
          : contexto;
    let caminho = construirCaminho(aba, contextoPedido);
    if (!caminho) {
      aplicarRota(analisarLocalizacao('/inicio', ''), { substituir: true });
      showToast('Página não encontrada, voltamos ao Início', 'info');
      return;
    }

    // Preserva parâmetros legados que ainda importam:
    // - ref do convite enquanto a pessoa não entrou (cadastro);
    // - pagamento ao ir para a Loja (aviso do retorno do Mercado Pago).
    try {
      const atuais = new URLSearchParams(window.location.search);
      const [base, busca = ''] = caminho.split('?');
      const params = new URLSearchParams(busca);
      if (!usuarioReal && atuais.get('ref') && !params.has('ref')) {
        params.set('ref', atuais.get('ref'));
      }
      if (aba === 'loja' && atuais.get('pagamento') && !params.has('pagamento')) {
        params.set('pagamento', atuais.get('pagamento'));
      }
      const buscaFinal = params.toString();
      caminho = buscaFinal ? `${base}?${buscaFinal}` : base;
    } catch {
      // Sem acesso à URL atual, navega só com o caminho construído.
    }

    const [pathname, busca = ''] = caminho.split('?');
    const novaRota = analisarLocalizacao(pathname, busca ? `?${busca}` : '');
    // Chat sem conversa cai na lista de conversas (ver rotas.js): o
    // contexto efetivo é o da rota analisada, não o pedido original.
    const contextoFinal = novaRota.tela === aba ? contextoPedido : novaRota.contexto;
    aplicarRota(novaRota, {
      substituir: Boolean(opcoes?.substituir),
      contexto: contextoFinal,
    });
  }, [aplicarRota, showToast, usuarioReal]);

  // Canonicaliza links antigos/aliases (/, /treinos, /grupos,
  // ?perfil=, /?pagamento=...) sem criar entrada nova no histórico.
  // Relê a URL atual porque telas filhas podem já ter limpado a query
  // (código de reset/verificação, parâmetro de pagamento) — nesse
  // caso, o parâmetro consumido não pode voltar para a URL.
  useEffect(() => {
    if (!rota.precisaRedirecionar) return;
    const atual = analisarUrlAtual();
    if (atual.precisaRedirecionar) {
      window.history.replaceState(
        {
          ...estadoHistoricoAtual(),
          gymWars: true,
          profundidade: profundidadeAtual(),
          contexto: atual.contexto,
        },
        '',
        `${atual.urlCanonica}${window.location.hash || ''}`
      );
    }
    if (atual.urlCanonica !== rota.urlCanonica || atual.precisaRedirecionar) {
      // A URL é um sistema externo ao React; sincronizar o estado
      // com ela aqui é o uso previsto do efeito.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRota(atual);
    }
  }, [rota.urlCanonica, rota.precisaRedirecionar]);

  // Marca a entrada inicial do histórico (profundidade 0) para o
  // Voltar interno saber se há para onde voltar.
  useEffect(() => {
    if (!estadoHistoricoAtual().gymWars) {
      window.history.replaceState(
        {
          gymWars: true,
          profundidade: 0,
          contexto: rotaRef.current.contexto,
          rolagemY: window.scrollY,
        },
        '',
        `${window.location.pathname}${window.location.search}${window.location.hash || ''}`
      );
    }
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  // Botão Voltar/Avançar do navegador e do Android.
  useEffect(() => {
    const aoVoltarOuAvancar = (evento) => {
      const analisada = analisarUrlAtual();
      const contextoGuardado = evento.state?.contexto;
      const contexto =
        contextoGuardado && typeof contextoGuardado === 'object'
          ? {
              ...contextoGuardado,
              ...(analisada.contexto || {}),
              nome: contextoGuardado.nome ?? analisada.contexto?.nome ?? null,
            }
          : analisada.contexto;
      if (analisada.precisaRedirecionar) {
        window.history.replaceState(
          {
            ...estadoHistoricoAtual(),
            gymWars: true,
            profundidade: profundidadeAtual(),
            contexto,
          },
          '',
          `${analisada.urlCanonica}${window.location.hash || ''}`
        );
      }
      setRota({ ...analisada, contexto });
      const rolagemY = evento.state?.rolagemY;
      window.requestAnimationFrame(() => {
        window.scrollTo(0, typeof rolagemY === 'number' ? rolagemY : 0);
      });
    };
    window.addEventListener('popstate', aoVoltarOuAvancar);
    return () => window.removeEventListener('popstate', aoVoltarOuAvancar);
  }, []);

  // Trocas de conta:
  // - entrar (deslogado/anônimo -> conta real): mantém a rota, que é
  //   o destino preservado do link que a pessoa abriu;
  // - sair explicitamente: volta ao Início, para a próxima conta não
  //   cair na tela da anterior;
  // - trocar direto de uma conta real para outra: volta ao Início;
  // - sessão expirada sem logout explícito: mantém o destino.
  const uidAnteriorRef = useRef(undefined);
  useEffect(() => {
    if (loading) return;
    const uidAtual = usuarioReal?.uid || null;
    const uidAnterior = uidAnteriorRef.current;
    if (uidAnterior !== undefined && uidAnterior !== uidAtual) {
      const logoutExplicito = (() => {
        try {
          const marcado = Boolean(
            window.sessionStorage.getItem(CHAVE_LOGOUT_EXPLICITO)
          );
          if (marcado) {
            window.sessionStorage.removeItem(CHAVE_LOGOUT_EXPLICITO);
          }
          return marcado;
        } catch {
          return false;
        }
      })();
      const trocouDeContaReal = Boolean(uidAnterior && uidAtual);
      const saiuExplicitamente = Boolean(uidAnterior && !uidAtual && logoutExplicito);
      if (trocouDeContaReal || saiuExplicitamente) {
        aplicarRota(analisarLocalizacao('/inicio', ''), { substituir: true });
      }
    }
    uidAnteriorRef.current = uidAtual;
  }, [loading, usuarioReal, aplicarRota]);

  // /entrar com sessão ativa e /admin sem ser o dono: redireciona.
  const adminBloqueadoRef = useRef(null);
  useEffect(() => {
    if (loading || !usuarioReal) return;
    if (rota.tela === 'entrar') {
      // Redirecionamento por regra de acesso: sincroniza URL/estado.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      aplicarRota(analisarLocalizacao('/inicio', ''), { substituir: true });
      return;
    }
    if (rota.tela === 'admin' && !isAdminUid(usuarioReal.uid)) {
      const chave = `${usuarioReal.uid}:${rota.urlCanonica}`;
      if (adminBloqueadoRef.current !== chave) {
        adminBloqueadoRef.current = chave;
        showToast('Página não encontrada, voltamos ao Início', 'info');
      }
      aplicarRota(analisarLocalizacao('/inicio', ''), { substituir: true });
    }
  }, [loading, usuarioReal, rota.tela, rota.urlCanonica, aplicarRota, showToast]);

  // Rota pública /perfil/<nickname> para visitante: sem conta real,
  // tenta login anônimo SÓ para ler o perfil (a regra do Firestore
  // exige isAuth()). Se falhar, mostra mensagem amigável.
  const perfilPublicoNick =
    rota.tela === 'perfil-publico' ? rota.contexto?.nickname || null : null;
  useEffect(() => {
    if (!perfilPublicoNick) {
      perfilAnonimoTentadoRef.current = null;
      return;
    }
    if (loading || usuarioReal || user?.isAnonymous) return;
    if (perfilAnonimoTentadoRef.current === perfilPublicoNick) return;
    perfilAnonimoTentadoRef.current = perfilPublicoNick;
    signInAnonymously(auth).catch(() => setPerfilAnonimoFalhouNick(perfilPublicoNick));
  }, [perfilPublicoNick, loading, usuarioReal, user]);

  const esqueleto = (
    <div className="min-h-screen bg-darkBg text-white pb-20">
      <header className="max-w-md mx-auto p-4 pb-0 flex items-center justify-between">
        <span className="font-black text-lg text-white">
          Gym <span className="text-[#00FF87]">Wars</span>
        </span>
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

  // Skeleton simples enquanto o Firebase valida o token: evita a tela
  // em branco/pulsando no primeiro acesso e em links diretos.
  if (loading) return esqueleto;

  // Fluxo de redefinição de senha (link do e-mail), mesmo logado.
  if (mostrarAuthReset && (!usuarioReal || resetSenhaPendente)) {
    return (
      <>
        <BannerOffline />
        <Suspense fallback={<p className="animate-pulse text-lg font-bold text-center py-8">A carregar Gym Wars...</p>}>
          <AuthScreen
            onResetFinalizado={() => {
              setResetSenhaPendente(false);
              if (usuarioReal) setMostrarAuthReset(false);
            }}
          />
        </Suspense>
      </>
    );
  }

  const shellVisitante = (conteudo) => (
    <div className="min-h-screen bg-darkBg text-white">
      <BannerOffline />
      <header className="max-w-md mx-auto p-4 pb-0">
        <button
          type="button"
          onClick={() => handleNavigate(usuarioReal ? 'home' : 'entrar')}
          className="font-black text-lg text-white flex items-center gap-2 hover:text-brand transition-colors cursor-pointer"
        >
          <House className="icone text-brand text-sm" aria-hidden="true" /> Gym Wars
        </button>
      </header>
      <main className="max-w-md mx-auto p-4">{conteudo}</main>
    </div>
  );

  // Sino-placeholder: mesmo botão (w-10 h-10, mesmas classes) do
  // CentroNotificacoes, sem badge, enquanto o componente real não
  // monta em tempo ocioso — o cabeçalho não desloca quando ele chega.
  // Tocar nele antecipa a montagem dos extras.
  const sinoPlaceholder = (
    <button
      type="button"
      onClick={() => setExtrasProntos(true)}
      aria-label="Notificações"
      title="Notificações"
      className="relative w-10 h-10 rounded-full bg-cardBg border border-gray-800 flex items-center justify-center text-gray-300 hover:text-white hover:border-brand transition-colors"
    >
      <Bell className="w-5 h-5" />
    </button>
  );

  const shellLogado = (conteudo, abaBottomNav) => (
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
          <House className="icone text-brand text-sm" aria-hidden="true" /> Gym Wars
        </button>
        {extrasProntos ? (
          <Suspense fallback={sinoPlaceholder}>
            <CentroNotificacoes onNavigate={handleNavigate} />
          </Suspense>
        ) : (
          sinoPlaceholder
        )}
      </header>
      <main className="max-w-md mx-auto p-4">
        <Suspense fallback={<p className="animate-pulse text-lg font-bold text-center py-8">A carregar Gym Wars...</p>}>
          {conteudo}
        </Suspense>
      </main>

      {/* Extras adiados para tempo ocioso (extrasProntos): montam
          instantes depois da primeira pintura, sem suprimir nenhum
          dos três — tutorial de primeiro acesso, pop-up de convite
          de duelo e oferta única do lembrete de check-in. */}
      {extrasProntos && (
        <Suspense fallback={null}>
          {/* Tutorial de primeiro acesso (só aparece no primeiro login) */}
          <Tutorial />

          {/* Pop-up de convite de duelo recebido (aceitar/recusar) */}
          <PopupConviteDuelo />

          {/* Pop-up de resultado de duelo encerrado/expirado (uma vez
              para cada participante, com a comparação) */}
          <PopupResultadoDuelo />

          {/* Oferta única do lembrete inteligente de check-in (após
              login com e-mail confirmado; some para sempre se
              recusar) */}
          <ModalLembreteCheckin />
        </Suspense>
      )}

      {/* Barra de menu fixa na parte inferior */}
      <BottomNav abaAtiva={abaBottomNav} onNavigate={handleNavigate} />
    </div>
  );

  // Endereço inexistente: 404 amigável, logado ou não — nunca cai na
  // tela de login sem explicação.
  if (rota.tipo === 'nao-encontrada') {
    const conteudo = (
      <NaoEncontradaScreen onNavigate={handleNavigate} logado={Boolean(usuarioReal)} />
    );
    return usuarioReal ? shellLogado(conteudo, null) : shellVisitante(conteudo);
  }

  // Documentos legais públicos (/privacidade e /termos, 17 dez
  // 2026): abrem sem login pelo link direto e também de dentro do
  // app (Perfil → Menu), mantendo o shell de quem está logado.
  if (abaAtiva === 'privacidade' || abaAtiva === 'termos') {
    const conteudo = (
      <Suspense fallback={<p className="animate-pulse text-lg font-bold text-center py-8">A carregar Gym Wars...</p>}>
        <DocumentoLegalScreen tipo={abaAtiva} onNavigate={handleNavigate} />
      </Suspense>
    );
    return usuarioReal ? shellLogado(conteudo, null) : shellVisitante(conteudo);
  }

  // Perfil público compartilhável para visitante (sem conta real):
  // shell mínimo, sem BottomNav e sem sino de notificações.
  if (perfilPublicoNick && !usuarioReal) {
    if (perfilAnonimoFalhouNick === perfilPublicoNick) {
      return shellVisitante(
        <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-2">
          <UserX className="icone text-3xl text-gray-600" aria-hidden="true" />
          <p className="text-sm text-gray-400 font-bold">Não foi possível abrir o perfil sem entrar.</p>
          <p className="text-xs text-gray-500">Faça login no Gym Wars para ver este perfil.</p>
          <button
            type="button"
            onClick={() => handleNavigate('entrar')}
            className="mt-2 bg-brand text-black font-bold px-4 py-2.5 rounded-xl text-xs hover:opacity-90"
          >
            Entrar no app
          </button>
        </div>
      );
    }
    if (!user?.isAnonymous) return esqueleto;
    return shellVisitante(
      <Suspense fallback={<p className="animate-pulse text-lg font-bold text-center py-8">A carregar Gym Wars...</p>}>
        <PerfilPublicoScreen
          onNavigate={handleNavigate}
          context={{ nickname: perfilPublicoNick, visitante: true, origem: navContext?.origem || 'home' }}
        />
      </Suspense>
    );
  }

  // Rota protegida (ou /entrar) sem conta real: tela de login na
  // própria URL — ao entrar, a pessoa cai na tela que queria abrir.
  if (!usuarioReal) {
    return (
      <>
        <BannerOffline />
        <Suspense fallback={<p className="animate-pulse text-lg font-bold text-center py-8">A carregar Gym Wars...</p>}>
          <AuthScreen />
        </Suspense>
      </>
    );
  }

  // /entrar logado e /admin sem ser o dono são redirecionados no
  // efeito acima; enquanto isso, não monta a tela errada.
  if (abaAtiva === 'entrar') return esqueleto;
  if (abaAtiva === 'admin' && !isAdminUid(usuarioReal.uid)) return esqueleto;

  const conteudo = (
    <>
      {abaAtiva === 'home' && <HomeScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'treinos' && <TreinoScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'ranking' && <RankingScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'perfil' && <PerfilScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'perfil-publico' && (
        <PerfilPublicoScreen
          key={navContext?.nickname || navContext?.id || 'perfil-publico'}
          onNavigate={handleNavigate}
          context={navContext}
        />
      )}
      {abaAtiva === 'amigos' && <AmigosScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'chat' && (
        <ChatScreen
          key={`${navContext?.tipo || ''}:${navContext?.id || ''}`}
          onNavigate={handleNavigate}
          context={navContext}
        />
      )}
      {abaAtiva === 'assistente' && <AssistenteScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'calendario' && <CalendarioScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'fotos' && <FotosScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'metas' && <MetasScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'conquistas' && <ConquistasScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'desafios' && <DesafiosScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'recordes' && <RecordesScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'duelos' && <DuelosScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'loja' && <LojaScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'convite' && <ConviteScreen onNavigate={handleNavigate} context={navContext} />}
      {abaAtiva === 'admin' && <AdminScreen onNavigate={handleNavigate} />}
    </>
  );

  const abaBottomNav =
    abaAtiva === 'chat'
      ? 'amigos'
      : ABA_PARA_BOTTOM_NAV[abaAtiva] || 'home';

  return shellLogado(conteudo, abaBottomNav);
}
