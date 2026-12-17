import React, { useEffect, useState } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { signOut } from 'firebase/auth'
import { db, auth } from '../firebase'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { calcularProgressoRPG, NOMES_MESES, currentMonthKey } from '../lib/constants'
import { nomeExibicao } from '../utils/firestoreHelpers'
import { notificarConviteAmizade } from '../utils/notificacoes'
import { resolverUidPorNickname } from '../utils/convites'
import { compartilharPerfil } from '../utils/perfilPublico'
import { buscarItemPorId, itemEquipadoPorTipo, corNickname, bannerEquipado, estiloFundoBanner } from '../utils/loja'
import Avatar from '../components/Avatar'
import LigaBadge from '../components/LigaBadge'
import { ArrowLeft, Brain, CalendarCheck, ChartColumn, Coins, Dumbbell, ExternalLink, Eye, Flame, HeartPulse, LogIn, MessageCircle, Share2, UserCheck, UserPlus, UserX } from 'lucide-react'

// Perfil público de outro usuário — SOMENTE LEITURA.
// Mostra o documento público users/{uid} (nome, nickname, foto, XP,
// atributos, sequência, check-ins, moedas, item equipado). Não mostra
// NADA do documento privado (email, objetivo, peso, fotos de evolução):
// esses campos nem são lidos aqui.
// Recebe o uid via context.id e a tela de origem via context.origem
// ('ranking' | 'home' | 'amigos'); o botão Voltar retorna para ela.
// Também aceita context.nickname (rota pública /perfil/<nick>), que é
// resolvido para uid com o mesmo padrão de busca por nickname.
// Se o uid for o do próprio usuário logado, redireciona para o Perfil.
// Modo `visitante` (context.visitante ou sessão anônima): sem botões de
// pedido de amizade/mensagem — só "Entrar no app" (ou "Abrir no app",
// se já estiver logado).
export default function PerfilPublicoScreen({ context, onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const toast = useToast()
  const origem = context?.origem || 'ranking'
  const visitante = context?.visitante === true || user?.isAnonymous === true

  // Uid a exibir: direto por context.id, ou resolvido de context.nickname.
  const [uid, setUid] = useState(context?.id || null)
  const [resolvendoNick, setResolvendoNick] = useState(!!context?.nickname && !context?.id)

  useEffect(() => {
    if (context?.id) {
      setUid(context.id)
      setResolvendoNick(false)
      return
    }
    if (!context?.nickname) {
      setUid(null)
      setResolvendoNick(false)
      return
    }
    let cancelado = false
    setResolvendoNick(true)
    resolverUidPorNickname(context.nickname)
      .then((uidResolvido) => {
        if (!cancelado) setUid(uidResolvido)
      })
      .finally(() => {
        if (!cancelado) setResolvendoNick(false)
      })
    return () => { cancelado = true }
  }, [context?.id, context?.nickname])

  const [perfil, setPerfil] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [naoEncontrado, setNaoEncontrado] = useState(false)
  // Solicitação de amizade já enviada para este usuário (id
  // determinístico deUid_paraUid, igual ao de AmigosScreen).
  const [solicitacaoEnviada, setSolicitacaoEnviada] = useState(false)
  const [enviandoSolicitacao, setEnviandoSolicitacao] = useState(false)

  const ehAmigo = Array.isArray(usuarioDados?.amigos) && usuarioDados.amigos.includes(uid)

  // Ver o próprio perfil: vai para a tela de Perfil (editável), não
  // para a versão pública. Substitui a entrada do histórico para o
  // Voltar não cair de novo neste redirecionamento.
  useEffect(() => {
    if (uid && user?.uid && uid === user.uid) {
      onNavigate && onNavigate('perfil', null, { substituir: true })
    }
  }, [uid, user?.uid, onNavigate])

  useEffect(() => {
    if (resolvendoNick) return
    if (!uid) {
      setCarregando(false)
      setNaoEncontrado(true)
      return
    }
    let cancelado = false
    async function carregar() {
      setCarregando(true)
      setNaoEncontrado(false)
      try {
        const snap = await getDoc(doc(db, 'users', uid))
        if (cancelado) return
        if (!snap.exists()) {
          setNaoEncontrado(true)
          setPerfil(null)
        } else {
          setPerfil({ id: snap.id, ...snap.data() })
        }
      } catch (err) {
        console.error('Erro ao carregar perfil público:', err)
        if (!cancelado) setNaoEncontrado(true)
      } finally {
        if (!cancelado) setCarregando(false)
      }
    }
    carregar()
    return () => { cancelado = true }
  }, [uid, resolvendoNick])

  // Voltar usa o histórico do navegador quando há para onde voltar;
  // num link direto, cai na tela de origem.
  const voltar = () => {
    if (onNavigate) onNavigate('__voltar', { fallback: origem })
  }

  // Verifica se já há uma solicitação de amizade pendente enviada para
  // este usuário (para mostrar "Solicitação enviada" em vez do botão).
  useEffect(() => {
    if (visitante) return
    if (!user?.uid || !uid || uid === user.uid) return
    let cancelado = false
    getDoc(doc(db, 'solicitacoes_amizade', `${user.uid}_${uid}`))
      .then((snap) => {
        if (!cancelado) setSolicitacaoEnviada(snap.exists() && snap.data()?.status === 'pendente')
      })
      .catch((err) => console.error('Erro ao verificar solicitação de amizade:', err))
    return () => { cancelado = true }
  }, [user?.uid, uid, visitante])

  // Adicionar amigo: mesmo fluxo de AmigosScreen (id determinístico,
  // sem duplicar pedido pendente, com notificação para quem recebe).
  const handleAdicionarAmigo = async () => {
    if (!user?.uid || !uid || ehAmigo || enviandoSolicitacao) return
    setEnviandoSolicitacao(true)
    try {
      const solicitacaoId = `${user.uid}_${uid}`
      const existente = await getDoc(doc(db, 'solicitacoes_amizade', solicitacaoId))
      if (existente.exists()) {
        setSolicitacaoEnviada(true)
        toast.showToast('Solicitação já enviada — aguardando resposta.', 'info')
        return
      }
      await setDoc(doc(db, 'solicitacoes_amizade', solicitacaoId), {
        deUid: user.uid,
        paraUid: uid,
        status: 'pendente',
        criadoEm: new Date().toISOString()
      })
      notificarConviteAmizade(
        uid,
        nomeExibicao(usuarioDados),
        solicitacaoId
      ).catch((err) => console.error('Erro ao notificar convite de amizade:', err))
      setSolicitacaoEnviada(true)
      toast.showToast('Solicitação enviada!', 'success')
    } catch (err) {
      console.error('Erro ao enviar solicitação de amizade:', err)
      toast.showToast('Erro ao enviar solicitação.', 'error')
    } finally {
      setEnviandoSolicitacao(false)
    }
  }

  // Enviar mensagem: abre o chat privado com este usuário. As regras de
  // chats_privados não exigem amizade mútua — só que o destinatário
  // exista — então funciona mesmo antes de aceitar o convite.
  const handleEnviarMensagem = () => {
    if (!uid || !perfil) return
    onNavigate && onNavigate('chat', {
      tipo: 'privado',
      id: uid,
      nome: nomeExibicao(perfil)
    })
  }

  // Compartilhar perfil: navigator.share com fallback de copiar o link.
  const handleCompartilharPerfil = async () => {
    if (!perfil) return
    const res = await compartilharPerfil(nomeExibicao(perfil))
    if (res.sucesso) {
      toast.showToast(res.modo === 'copiado' ? 'Link do perfil copiado!' : 'Perfil compartilhado!', 'success')
    } else if (!res.cancelado) {
      toast.showToast(res.erro || 'Não foi possível compartilhar o perfil.', 'error')
    }
  }

  // Modo visitante: "Entrar no app" vai para a tela de login pela
  // rota /entrar, sem recarregar a página. A sessão anônima é
  // encerrada antes, para o app não reabrir como anônimo.
  const handleEntrarNoApp = async () => {
    try {
      await signOut(auth)
    } catch (err) {
      console.error('Erro ao encerrar sessão anônima:', err)
    }
    if (onNavigate) onNavigate('entrar')
  }

  // Modo visitante com usuário logado: volta para o app (Início).
  const handleAbrirNoApp = () => {
    if (onNavigate) onNavigate('home')
  }

  if (carregando) {
    return (
      <section className="space-y-5 fade-in">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
          <p className="text-sm text-gray-400 text-center py-8 animate-pulse">A carregar perfil...</p>
        </div>
      </section>
    )
  }

  if (naoEncontrado || !perfil) {
    return (
      <section className="space-y-5 fade-in">
        {!visitante && (
          <button
            onClick={voltar}
            className="text-xs font-bold text-brand flex items-center gap-1.5 hover:underline cursor-pointer"
          >
            <ArrowLeft className="icone" aria-hidden="true" /> Voltar
          </button>
        )}
        <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-2">
          <UserX className="icone text-3xl text-gray-600" aria-hidden="true" />
          <p className="text-sm text-gray-400 font-bold">Perfil não encontrado.</p>
          <p className="text-xs text-gray-500">Esse usuário pode ter sido removido.</p>
          {visitante && (
            <button
              onClick={handleEntrarNoApp}
              className="mt-2 bg-brand text-black font-bold px-4 py-2.5 rounded-xl text-xs hover:opacity-90"
            >
              Entrar no app
            </button>
          )}
        </div>
      </section>
    )
  }

  const rpg = calcularProgressoRPG(perfil.xp || 0)
  const xp = perfil.xp || 0
  const xpTemporada = perfil.xpTemporada || 0
  // Na virada do mês, xpMensal guardado ainda é do mês passado até o
  // próximo ganho de XP zerar (mesXp !== mês corrente): exibir 0.
  const xpMensal = perfil.mesXp === currentMonthKey() ? perfil.xpMensal || 0 : 0
  const nomeMesAtual = NOMES_MESES[new Date().getMonth()].toLowerCase()

  // Itens equipados da Loja (por tipo): título, moldura, banner e cor
  // de nick ficam equipados ao mesmo tempo, cada um no seu tipo.
  const tituloEquipado = itemEquipadoPorTipo(perfil, 'titulo')
  const tituloExibido = tituloEquipado ? tituloEquipado.nome : rpg.titulo
  // Cor do título: a do título equipado; sem título, a do tema equipado
  // (Tema Fogo deixa o título vermelho); sem nenhum, a cor do nível.
  const temaEquipado = itemEquipadoPorTipo(perfil, 'tema')
  const corTitulo = tituloEquipado ? tituloEquipado.cor : (temaEquipado ? temaEquipado.cor : null)
  const molduraEquipada = itemEquipadoPorTipo(perfil, 'moldura')
  const banner = bannerEquipado(perfil)
  const corNick = corNickname(perfil)

  const atributos = [
    { nome: 'Força', valor: perfil.forca || 0, icone: Dumbbell, cor: 'text-red-400' },
    { nome: 'Resistência', valor: perfil.resistencia || 0, icone: HeartPulse, cor: 'text-blue-400' },
    { nome: 'Disciplina', valor: perfil.disciplina || 0, icone: Brain, cor: 'text-purple-400' },
  ]

  return (
    <section className="space-y-5 fade-in">
      {!visitante && (
        <button
          onClick={voltar}
          className="text-xs font-bold text-brand flex items-center gap-1.5 hover:underline cursor-pointer"
        >
          <ArrowLeft className="icone" aria-hidden="true" /> Voltar
        </button>
      )}

      {/* Cartão do usuário — somente leitura, com o banner equipado como
          fundo, por baixo do conteúdo, com véu escuro para o texto
          continuar legível (igual ao Perfil e à Home). */}
      <div className="relative rounded-xl border border-gray-800 overflow-hidden" style={estiloFundoBanner(banner)}>
        {/* Véu escuro sobre o banner de fundo: a imagem fica visível por
            baixo do conteúdo, mas o texto continua legível. */}
        <div aria-hidden="true" className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(13,14,21,0.45) 0%, rgba(13,14,21,0.72) 100%)' }} />
        <div className="relative p-4 space-y-4">
        <div className="flex items-center gap-4">
          <Avatar photoURL={perfil.photoURL} nome={nomeExibicao(perfil)} size="lg" frame={molduraEquipada} />
          <div className="flex-1 min-w-0">
            <h2
              className="font-bold text-lg truncate"
              style={corNick ? { color: corNick } : { color: '#fff' }}
            >@{nomeExibicao(perfil)}</h2>
            <span className={`text-xs font-semibold ${corTitulo ? '' : rpg.titleColor}`} style={corTitulo ? { color: corTitulo } : undefined}>{tituloExibido}</span>
            {/* Liga mensal — XP do mês corrente */}
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <LigaBadge xpMensal={xpMensal} />
              <span className="text-[11px] text-gray-400">
                — {xpMensal.toLocaleString('pt-BR')} XP em {nomeMesAtual}
              </span>
            </div>
          </div>
        </div>

        {/* Nível / XP */}
        <div>
          <div className="flex justify-between text-xs text-gray-400 mb-1">
            <span className="font-bold text-white">Nível {rpg.nivel}</span>
            <span>{rpg.xpAtualNivel || 0}/{rpg.xpNecessarioNivel || 100} XP</span>
          </div>
          <div className="w-full bg-gray-800 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-brand h-full transition-all duration-500"
              style={{ width: `${Math.min(100, rpg.pctNivel || 0)}%` }}
            ></div>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">{xp} XP no total • {xpTemporada.toLocaleString('pt-BR')} XP na temporada</p>
        </div>

        {/* Atributos */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-800/80 text-center text-xs">
          {atributos.map((a) => (
            <div key={a.nome} className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
              <span className={`${a.cor} font-bold block`}>
                <a.icone className="icone" aria-hidden="true" /> {a.valor}
              </span>
              <span className="text-[9px] text-gray-500 uppercase">{a.nome}</span>
            </div>
          ))}
        </div>
        </div>
      </div>

      {/* Ações: no modo visitante não há pedido de amizade nem mensagem
          — só entrar/abrir o app. Fora dele, adicionar amigo e mensagem
          (antes o perfil público não tinha nenhuma ação). */}
      {visitante ? (
        <div className="flex gap-2">
          {user && !user.isAnonymous ? (
            <button
              onClick={handleAbrirNoApp}
              className="flex-1 bg-brand text-black font-bold px-3 py-3 rounded-xl text-xs hover:opacity-90 flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="icone" aria-hidden="true" /> Abrir no app
            </button>
          ) : (
            <button
              onClick={handleEntrarNoApp}
              className="flex-1 bg-brand text-black font-bold px-3 py-3 rounded-xl text-xs hover:opacity-90 flex items-center justify-center gap-1.5"
            >
              <LogIn className="icone" aria-hidden="true" /> Entrar no app
            </button>
          )}
        </div>
      ) : (
      <div className="flex gap-2">
        {ehAmigo ? (
          <span className="flex-1 bg-gray-900/50 border border-gray-800 rounded-xl px-3 py-3 text-center text-xs font-bold text-gray-400 flex items-center justify-center gap-1.5">
            <UserCheck className="icone text-brand" aria-hidden="true" /> Vocês já são amigos
          </span>
        ) : (
          <button
            onClick={handleAdicionarAmigo}
            disabled={solicitacaoEnviada || enviandoSolicitacao}
            className={`flex-1 font-bold px-3 py-3 rounded-xl text-xs flex items-center justify-center gap-1.5 ${
              solicitacaoEnviada
                ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 cursor-not-allowed'
                : 'bg-brand text-black hover:opacity-90'
            }`}
          >
            <UserPlus className="icone" aria-hidden="true" />
            {enviandoSolicitacao ? 'Enviando...' : solicitacaoEnviada ? 'Solicitação enviada' : 'Adicionar amigo'}
          </button>
        )}
        <button
          onClick={handleEnviarMensagem}
          className="flex-1 bg-brand/20 text-brand border border-brand/40 font-bold px-3 py-3 rounded-xl text-xs hover:bg-brand/30 flex items-center justify-center gap-1.5"
        >
          <MessageCircle className="icone" aria-hidden="true" /> Enviar mensagem
        </button>
      </div>
      )}

      <button
        onClick={handleCompartilharPerfil}
        className="w-full bg-gray-900 border border-gray-700 text-white font-bold px-3 py-3 rounded-xl text-xs hover:border-brand flex items-center justify-center gap-1.5"
      >
        <Share2 className="icone text-brand" aria-hidden="true" /> Compartilhar perfil
      </button>

      {/* Estatísticas — somente leitura */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2 text-sm">
        <h3 className="font-bold text-brand text-sm flex items-center gap-2">
          <ChartColumn className="icone" aria-hidden="true" /> Estatísticas
        </h3>
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-800 text-center">
            <p className="text-xs text-gray-400 flex items-center justify-center gap-1">
              <Flame className="icone text-orange-400" aria-hidden="true" /> Sequência
            </p>
            <p className="text-base font-bold text-white">{perfil.streak || 0} {(perfil.streak || 0) === 1 ? 'dia' : 'dias'}</p>
          </div>
          <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-800 text-center">
            <p className="text-xs text-gray-400 flex items-center justify-center gap-1">
              <CalendarCheck className="icone text-brand" aria-hidden="true" /> Check-ins
            </p>
            <p className="text-base font-bold text-white">{perfil.checkinsTotal || 0}</p>
          </div>
          <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-800 text-center">
            <p className="text-xs text-gray-400 flex items-center justify-center gap-1">
              <Coins className="icone text-yellow-400" aria-hidden="true" /> Moedas
            </p>
            <p className="text-base font-bold text-white">{perfil.moedas || 0}</p>
          </div>
        </div>
        {perfil.criadoEm && (
          <p className="text-[11px] text-gray-500 text-center">
            Membro desde {new Date(perfil.criadoEm).toLocaleDateString('pt-BR')}
          </p>
        )}
      </div>

      <p className="text-[11px] text-gray-500 text-center flex items-center justify-center gap-1.5">
        <Eye className="icone" aria-hidden="true" /> Perfil público — somente visualização, sem edição.
      </p>
    </section>
  )
}
