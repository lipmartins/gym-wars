import React, { useEffect, useMemo, useState } from 'react'
import {
  Bell,
  BellRing,
  CheckCheck,
  Trash2,
  UserPlus,
  Shield,
  Trophy,
  CalendarClock,
  Medal,
  MessageCircle,
  Sparkles,
  Swords,
  Coins,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import {
  assinarNotificacoes,
  marcarNotificacaoComoLida,
  marcarTodasComoLidas,
  excluirNotificacao,
  sincronizarNotificacoesDerivadas,
  contarNaoLidas,
  metadadosTipo,
} from '../utils/notificacoes'

// Ícone lucide por tipo de notificação.
const ICONES_POR_TIPO = {
  convite_amizade: UserPlus,
  convite_grupo: Shield,
  ranking_ultrapassado: Trophy,
  desafio_terminando: CalendarClock,
  conquista: Medal,
  mensagem: MessageCircle,
  duelo: Swords,
  compra_moedas: Coins,
  geral: Sparkles,
}

// Central de notificações: sino com contador de não lidas + painel com
// a lista, marcar como lida / marcar todas como lidas / excluir.
//
// Montagem (a cargo do coordenador — ver NOTA DE INTEGRAÇÃO no
// relatório): o componente é autocontido; basta renderizá-lo num
// lugar sempre visível, por exemplo no topo do App.jsx:
//   <CentroNotificacoes onNavigate={handleNavigate} />
// O `onNavigate` é opcional: quando informado, tocar numa notificação
// abre a aba correspondente (amigos, grupos, ranking, desafios,
// conquistas). Sem ele, tocar só marca como lida.
export default function CentroNotificacoes({ onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const toast = useToast()
  const [aberto, setAberto] = useState(false)
  const [notificacoes, setNotificacoes] = useState([])
  const [carregando, setCarregando] = useState(true)
  // Lista paginada: mostra só as 10 mais recentes, com "ver todas".
  const [mostrarTodas, setMostrarTodas] = useState(false)
  // Ids que estavam não lidas quando o painel abriu: já são marcadas
  // como lidas (badge limpa ao abrir), mas mantêm o destaque visual
  // enquanto o painel está aberto, para a pessoa ver o que era novo.
  const [novasNaAbertura, setNovasNaAbertura] = useState(() => new Set())

  // Escuta em tempo real as notificações do usuário.
  useEffect(() => {
    if (!user?.uid) return undefined

    return assinarNotificacoes(user.uid, (lista) => {
      setNotificacoes(lista)
      setCarregando(false)
    })
  }, [user?.uid])

  // Gera as notificações derivadas (convites pendentes, fim do desafio
  // semanal, ultrapassagem no ranking, conquistas) na primeira
  // montagem da sessão com os dados do usuário carregados.
  useEffect(() => {
    if (!user?.uid || !usuarioDados) return
    sincronizarNotificacoesDerivadas(user.uid, usuarioDados)
  }, [user?.uid, usuarioDados])

  const naoLidas = useMemo(() => contarNaoLidas(notificacoes), [notificacoes])
  const temNaoLidas = naoLidas > 0

  // Marca como lidas só as notificações EXIBIDAS (as 10 visíveis, ou
  // todas se "ver todas" estiver expandido). Notificação que chega
  // com o painel aberto não entra no conjunto e continua não lida —
  // não some sem ser vista. Antes, abrir o painel não marcava nada e
  // o badge só limpava no botão manual "Lidas" (validação 12 dez).
  const marcarExibidasComoLidas = (exibidas) => {
    if (!user?.uid) return
    const naoLidasExibidas = exibidas.filter((n) => !n.lida)
    if (naoLidasExibidas.length === 0) return
    const ids = new Set(naoLidasExibidas.map((n) => n.id))
    setNovasNaAbertura((atual) => new Set([...atual, ...ids]))
    // Otimista: o badge limpa na hora, sem esperar o snapshot voltar.
    setNotificacoes((lista) =>
      lista.map((n) => (ids.has(n.id) ? { ...n, lida: true } : n))
    )
    marcarTodasComoLidas(user.uid, naoLidasExibidas).catch((err) =>
      console.error('Erro ao marcar notificações exibidas como lidas:', err)
    )
  }

  const handleAbrirFechar = () => {
    if (!aberto) {
      setNovasNaAbertura(new Set())
      marcarExibidasComoLidas(mostrarTodas ? notificacoes : notificacoes.slice(0, 10))
    }
    setAberto((v) => !v)
  }

  const handleAlternarMostrarTodas = () => {
    // Expandir exibe o restante: o que passou a ser exibido também
    // conta como visto.
    if (!mostrarTodas) marcarExibidasComoLidas(notificacoes)
    setMostrarTodas((v) => !v)
  }

  const handleTocarNotificacao = async (notificacao) => {
    if (!user?.uid) return
    if (!notificacao.lida) {
      // Otimista: o badge limpa na hora, sem esperar o snapshot voltar.
      setNotificacoes((lista) =>
        lista.map((n) => (n.id === notificacao.id ? { ...n, lida: true } : n))
      )
      await marcarNotificacaoComoLida(user.uid, notificacao.id)
    }
    // Notificação de mensagem: abre O CHAT ESPECÍFICO (privado ou grupo),
    // usando o `dados` gravado na criação ({ tipo, id, nome }).
    const dados = notificacao.dados
    if (
      dados &&
      typeof dados === 'object' &&
      (dados.tipo === 'privado' || dados.tipo === 'grupo') &&
      dados.id &&
      onNavigate
    ) {
      setAberto(false)
      // Notificações antigas gravavam dados.id = destinatário (a
      // própria pessoa): nesse caso o chat certo é com o remetente
      // (deUid), não consigo mesmo. O nome vai vazio de propósito —
      // o ChatScreen busca o nickname do remetente (antes ia o
      // genérico "Conversa" e o título ficava "Chat com Conversa").
      const contextoChat =
        dados.tipo === 'privado' && dados.id === user.uid && notificacao.deUid
          ? { tipo: 'privado', id: notificacao.deUid, nome: null }
          : dados
      onNavigate('chat', contextoChat)
      return
    }
    const meta = metadadosTipo(notificacao.tipo)
    const rota = notificacao.rota || meta.rota
    if (rota && onNavigate) {
      setAberto(false)
      // A tela Amigos tem abas internas (Feed/Amigos/Clãs): convite de
      // amizade e mensagem caem na lista de amigos (a conversa abre ao
      // tocar no amigo; a aba Mensagens saiu em 17 dez 2026).
      if (rota === 'amigos') {
        onNavigate('amigos', { abaAmigos: 'amigos' })
      } else {
        onNavigate(rota)
      }
    }
  }

  const handleMarcarTodas = async () => {
    if (!user?.uid) return
    // Otimista: badge limpa na hora.
    setNotificacoes((lista) => lista.map((n) => ({ ...n, lida: true })))
    try {
      const ok = await marcarTodasComoLidas(user.uid, notificacoes)
      if (!ok) toast.showToast('Não foi possível marcar todas como lidas.', 'error')
    } catch (err) {
      console.error('Erro ao marcar todas como lidas:', err)
      toast.showToast('Não foi possível marcar todas como lidas.', 'error')
    }
  }

  const handleExcluir = async (e, notificacaoId) => {
    e.stopPropagation()
    if (!user?.uid) return
    setNotificacoes((lista) => lista.filter((n) => n.id !== notificacaoId))
    try {
      const ok = await excluirNotificacao(user.uid, notificacaoId)
      if (!ok) toast.showToast('Não foi possível excluir a notificação.', 'error')
    } catch (err) {
      console.error('Erro ao excluir notificação:', err)
      toast.showToast('Não foi possível excluir a notificação.', 'error')
    }
  }

  if (!user) return null

  // Só as 10 mais recentes por padrão (assinarNotificacoes já ordena
  // por data); "ver todas" expande a lista.
  const notificacoesVisiveis = mostrarTodas ? notificacoes : notificacoes.slice(0, 10)

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleAbrirFechar}
        aria-label={temNaoLidas ? `${naoLidas} notificações não lidas` : 'Notificações'}
        title="Notificações"
        className="relative w-10 h-10 rounded-full bg-cardBg border border-gray-800 flex items-center justify-center text-gray-300 hover:text-white hover:border-brand transition-colors"
      >
        {temNaoLidas ? (
          <BellRing className="w-5 h-5 text-brand" />
        ) : (
          <Bell className="w-5 h-5" />
        )}
        {temNaoLidas && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-[#0D0E15]">
            {naoLidas > 9 ? '9+' : naoLidas}
          </span>
        )}
      </button>

      {aberto && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setAberto(false)}
            aria-hidden="true"
          />
          <div className="fixed z-50 top-16 right-4 left-4 sm:left-auto sm:right-4 sm:w-96 max-w-md mx-auto bg-cardBg border border-gray-800 rounded-xl shadow-2xl shadow-black/60 overflow-hidden fade-in">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
              <h3 className="font-bold text-white text-sm flex items-center gap-2">
                <Bell className="w-4 h-4 text-brand" /> Notificações
                {temNaoLidas && (
                  <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {naoLidas} nova{naoLidas === 1 ? '' : 's'}
                  </span>
                )}
              </h3>
              <div className="flex items-center gap-1">
                {temNaoLidas && (
                  <button
                    type="button"
                    onClick={handleMarcarTodas}
                    title="Marcar todas como lidas"
                    className="flex items-center gap-1 text-[11px] font-bold text-brand hover:opacity-80 px-2 py-1 rounded-lg"
                  >
                    <CheckCheck className="w-4 h-4" /> Lidas
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAberto(false)}
                  aria-label="Fechar notificações"
                  className="text-gray-400 hover:text-white p-1 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-h-[60vh] overflow-y-auto">
              {carregando ? (
                <p className="text-gray-500 text-sm text-center py-8 animate-pulse">
                  A carregar notificações...
                </p>
              ) : notificacoes.length === 0 ? (
                <div className="text-center py-10 px-4 space-y-2">
                  <Bell className="w-8 h-8 text-gray-600 mx-auto" />
                  <p className="text-sm text-gray-400 font-bold">Nenhuma notificação por aqui.</p>
                  <p className="text-xs text-gray-500">
                    Convites, conquistas e novidades do ranking vão aparecer aqui.
                  </p>
                </div>
              ) : (
                <>
                <ul className="divide-y divide-gray-800/80">
                  {notificacoesVisiveis.map((n) => {
                    const Icone = ICONES_POR_TIPO[n.tipo] || Sparkles
                    const meta = metadadosTipo(n.tipo)
                    // Destaque de "nova": não lida de verdade ou marcada
                    // como lida ao abrir este painel (badge já limpou,
                    // mas a pessoa ainda vê o que era novo).
                    const ehNova = !n.lida || novasNaAbertura.has(n.id)
                    return (
                      // Dois botões IRMÃOS dentro do <li>: o principal
                      // (abre a notificação) e o de excluir. Antes a
                      // lixeira era um elemento clicável aninhado dentro
                      // do botão principal (HTML inválido e clique
                      // ambíguo).
                      <li key={n.id} className="flex items-stretch">
                        <button
                          type="button"
                          onClick={() => handleTocarNotificacao(n)}
                          className={`flex-1 min-w-0 flex items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-900/60 ${
                            ehNova ? 'bg-brand/5' : 'opacity-70'
                          }`}
                        >
                          <span
                            className={`mt-0.5 shrink-0 w-9 h-9 rounded-full bg-gray-900 border border-gray-800 flex items-center justify-center ${meta.cor}`}
                          >
                            <Icone className="w-4 h-4" />
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="flex items-center gap-2">
                              <span className="text-sm font-bold text-white truncate">{n.titulo}</span>
                              {ehNova && (
                                <span className="shrink-0 w-2 h-2 rounded-full bg-brand" title="Nova" />
                              )}
                            </span>
                            {n.texto && (
                              <span className="block text-xs text-gray-400 mt-0.5 leading-snug">{n.texto}</span>
                            )}
                            <span className="block text-[10px] text-gray-500 mt-1">
                              {formatarQuando(n.criadoEm)}
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleExcluir(e, n.id)}
                          title="Excluir notificação"
                          aria-label="Excluir notificação"
                          className="shrink-0 min-w-[44px] px-2 text-gray-500 hover:text-red-400 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {notificacoes.length > 10 && (
                  <button
                    type="button"
                    onClick={handleAlternarMostrarTodas}
                    className="w-full py-2.5 text-xs font-bold text-brand hover:bg-gray-900/60 border-t border-gray-800"
                  >
                    {mostrarTodas ? 'Ver menos' : `Ver todas (${notificacoes.length})`}
                  </button>
                )}
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// "há 5 min", "há 2 h", "ontem" ou a data em pt-BR.
function formatarQuando(criadoEm) {
  if (!criadoEm) return ''
  const data = new Date(criadoEm)
  if (Number.isNaN(data.getTime())) return ''
  const diffMs = Date.now() - data.getTime()
  const minutos = Math.floor(diffMs / 60000)
  if (minutos < 1) return 'agora mesmo'
  if (minutos < 60) return `há ${minutos} min`
  const horas = Math.floor(minutos / 60)
  if (horas < 24) return `há ${horas} h`
  const dias = Math.floor(horas / 24)
  if (dias === 1) return 'ontem'
  if (dias < 7) return `há ${dias} dias`
  return data.toLocaleDateString('pt-BR')
}
