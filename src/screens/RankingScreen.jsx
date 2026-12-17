import React, { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { calcularProgressoRPG, currentMonthKey } from '../lib/constants'
import { deduplicarUsuarios, nomeExibicao } from '../utils/firestoreHelpers'
import { buscarResumosPorListaIds, carregarRankingResumos } from '../utils/resumoPerfil'
import {
  LIMITE_EXIBICAO,
  arquivarMesAnteriorSeNecessario,
  buscarRankingMesAnterior,
  rotuloMes,
} from '../utils/rankingMensal'
import { derivarLigaMesAnterior, ligaPorId } from '../utils/ligas'
import LigaBadge from '../components/LigaBadge'
import Avatar from '../components/Avatar'
import { corNickname, itemEquipadoPorTipo } from '../utils/loja'
import { ChevronRight, Crown, Globe, History, Medal, Trophy, Users } from 'lucide-react'

// Cache em memória entre visitas à aba: sair e voltar mostra a lista
// anterior na hora (sem "A carregar ranking...") e atualiza atrás.
const cacheRanking = { todos: null, amigos: null, chaveAmigos: '', mesAnterior: undefined, ligaMesAnterior: undefined }

// Ranking de usuários por XP — mesma lógica de ordenação que o
// carregarRanking() de utils/firestoreHelpers.js (orderBy xp desc),
// lendo a coleção 'users', que é onde o AuthContext grava os perfis.
// Aba "Todos": ranking geral por XP (limit 50).
// Aba "Amigos": só o usuário logado + amigos, ordenados por xpTemporada.
export default function RankingScreen({ onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const { showToast } = useToast()
  const [aba, setAba] = useState('todos')
  const [ranking, setRanking] = useState(() => cacheRanking.todos || [])
  const [carregando, setCarregando] = useState(() => !cacheRanking.todos)
  const [erro, setErro] = useState(null)
  const [tentativa, setTentativa] = useState(0)

  // Ranking do mês anterior (snapshot em rankings_mensais/{AAAA-MM}).
  const [mesAnterior, setMesAnterior] = useState(() => cacheRanking.mesAnterior ?? null)
  const [carregandoMesAnterior, setCarregandoMesAnterior] = useState(() => cacheRanking.mesAnterior === undefined)
  const mesAnteriorTentado = useRef(false)

  const amigosUids = usuarioDados?.amigos || []

  // Mês anterior na aba Amigos: só eu + amigos (o snapshot é geral).
  // O vencedor já aparece no cartão em destaque, então a lista começa
  // no 2º colocado, com as posições reais (sem duplicar o vencedor).
  const topMesAnterior = !mesAnterior || !Array.isArray(mesAnterior.top)
    ? []
    : deduplicarUsuarios(mesAnterior.top).filter(
        (d) => aba !== 'amigos' || d.uid === user?.uid || amigosUids.includes(d.uid)
      )

  useEffect(() => {
    let cancelado = false

    async function carregarTodos() {
      return carregarRankingResumos(50, (doCache) => {
        if (!cancelado && doCache.length > 0) {
          cacheRanking.todos = doCache
          setRanking(doCache)
          setCarregando(false)
        }
      })
    }

    async function carregarAmigos() {
      const uids = [user?.uid, ...amigosUids].filter(Boolean)
      const unicos = [...new Set(uids)]
      const usuarios = await buscarResumosPorListaIds(unicos, (doCache) => {
        if (!cancelado && doCache.length > 0) {
          setRanking([...doCache].sort((a, b) => (b.xpTemporada || 0) - (a.xpTemporada || 0)))
          setCarregando(false)
        }
      })
      return usuarios.sort((a, b) => (b.xpTemporada || 0) - (a.xpTemporada || 0))
    }

    async function carregar() {
      const chaveAmigos = JSON.stringify(amigosUids)
      const emCache = aba === 'amigos'
        ? (cacheRanking.chaveAmigos === chaveAmigos ? cacheRanking.amigos : null)
        : cacheRanking.todos
      if (emCache) {
        setRanking(emCache)
        setCarregando(false)
      } else {
        setCarregando(true)
      }
      setErro(null)
      try {
        const lista = aba === 'amigos' ? await carregarAmigos() : await carregarTodos()
        if (cancelado) return
        if (aba === 'amigos') {
          cacheRanking.amigos = lista
          cacheRanking.chaveAmigos = chaveAmigos
        } else {
          cacheRanking.todos = lista
        }
        setRanking(lista)
      } catch (err) {
        console.error('Erro ao carregar ranking:', err)
        if (!cancelado && !emCache) setErro('Não foi possível carregar o ranking. Tente novamente.')
      } finally {
        if (!cancelado) setCarregando(false)
      }
    }

    carregar()
    return () => {
      cancelado = true
    }
    // O efeito depende só da lista de amigos (serializada): antes
    // dependia de `usuarioDados` inteiro e recarregava o ranking a cada
    // mudança de qualquer campo do perfil (moedas, streak, ...).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tentativa, aba, user?.uid, JSON.stringify(amigosUids)])

  // Liga do mês anterior: derivada do ranking mensal arquivado
  // (M-14, só leitura — ver utils/ligas.js derivarLigaMesAnterior).
  // Roda uma única vez por abertura da tela; best-effort.
  const [ligaMesAnterior, setLigaMesAnterior] = useState(() => cacheRanking.ligaMesAnterior ?? null)
  const ligaMesAnteriorCarregada = useRef(false)
  useEffect(() => {
    if (!user?.uid || ligaMesAnteriorCarregada.current) return
    ligaMesAnteriorCarregada.current = true
    let cancelado = false
    // Fora do caminho crítico: a liga do mês anterior é detalhe do
    // cabeçalho e não pode competir com a lista principal.
    const timer = setTimeout(() => {
      derivarLigaMesAnterior(user.uid).then((derivada) => {
        if (derivada) cacheRanking.ligaMesAnterior = derivada
        if (!cancelado && derivada) setLigaMesAnterior(derivada)
      })
    }, 600)
    return () => {
      cancelado = true
      clearTimeout(timer)
    }
  }, [user?.uid])

  // Mês anterior: arquiva o ranking do mês que terminou (se ainda não
  // existir snapshot dele) e carrega o snapshot mais recente para exibir.
  // Roda uma única vez por abertura da tela e nunca quebra o ranking atual:
  // qualquer falha só deixa a seção do mês anterior no estado vazio.
  useEffect(() => {
    if (mesAnteriorTentado.current) return
    mesAnteriorTentado.current = true
    let cancelado = false

    async function carregarMesAnterior() {
      if (cacheRanking.mesAnterior === undefined) setCarregandoMesAnterior(true)
      try {
        const arquivamento = await arquivarMesAnteriorSeNecessario()
        if (!cancelado && arquivamento?.motivo === 'erro') {
          // Falha visível (discreta), não silenciosa.
          showToast('Não foi possível arquivar o ranking do mês anterior.', 'error')
        }
        const snapshot = await buscarRankingMesAnterior()
        cacheRanking.mesAnterior = snapshot
        if (!cancelado) setMesAnterior(snapshot)
      } catch (err) {
        console.error('Erro ao carregar ranking do mês anterior:', err)
        if (!cancelado) {
          showToast('Não foi possível carregar o ranking do mês anterior.', 'error')
        }
      } finally {
        if (!cancelado) setCarregandoMesAnterior(false)
      }
    }

    // Adiado: arquivar/buscar o mês anterior (docs com top 50 e fotos)
    // não pode competir com a lista principal na abertura da aba.
    const timer = setTimeout(carregarMesAnterior, 600)
    return () => {
      cancelado = true
      clearTimeout(timer)
    }
  }, [showToast])

  const mostrarXpTemporada = aba === 'amigos'
  const semAmigos = aba === 'amigos' && amigosUids.length === 0

  // Posição do usuário no ranking carregado: o top 50 é o que foi
  // baixado, então fora dele só dá para dizer "fora do top 50" (o rank
  // exato exigiria varrer a coleção inteira).
  const minhaPosicao = ranking.findIndex((d) => d.id === user?.uid)
  const meuXpNoRanking = minhaPosicao >= 0
    ? (mostrarXpTemporada ? ranking[minhaPosicao].xpTemporada || 0 : ranking[minhaPosicao].xp || 0)
    : null

  return (
    <section className="space-y-5 fade-in">
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-1">
        <h2 className="font-bold text-base text-brand flex items-center gap-2">
          <Trophy className="icone" aria-hidden="true" />{' '}
          {aba === 'amigos' ? 'Ranking da temporada entre amigos' : 'Ranking geral'}
        </h2>
        <p className="text-xs text-gray-400">
          {aba === 'amigos'
            ? 'Você e seus amigos pelo XP da temporada. Complete treinos e check-ins para subir de nível.'
            : 'Todos os atletas pelo XP total acumulado. Complete treinos e check-ins para subir de nível.'}
        </p>
        {/* Liga do mês anterior: derivada do ranking arquivado; cai para
            o campo legado do perfil quando ele existir (M-14). */}
        {(ligaMesAnterior?.mes || usuarioDados?.ligaMesAnterior?.mes) ? (
          <p className="text-xs text-gray-400 flex items-center gap-2 flex-wrap">
            Mês anterior ({rotuloMes((ligaMesAnterior || usuarioDados.ligaMesAnterior).mes)}):
            <LigaBadge liga={ligaPorId((ligaMesAnterior || usuarioDados.ligaMesAnterior).liga)} />
          </p>
        ) : (
          <p className="text-xs text-gray-500">Mês anterior: —</p>
        )}
      </div>

      <div className="flex bg-cardBg p-1 rounded-2xl border border-gray-800">
        <button
          onClick={() => setAba('todos')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            aba === 'todos'
              ? 'bg-brand text-black shadow-lg shadow-brand/20'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Globe className="icone" aria-hidden="true" /> Todos — XP total
        </button>
        <button
          onClick={() => setAba('amigos')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            aba === 'amigos'
              ? 'bg-brand text-black shadow-lg shadow-brand/20'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Users className="icone" aria-hidden="true" /> Amigos — XP da temporada
        </button>
      </div>

      {/* Posição do usuário no ranking carregado (top 50). */}
      {!carregando && !erro && ranking.length > 0 && (
        <div className="bg-brand/10 border border-brand/40 rounded-xl px-4 py-3 text-center">
          {minhaPosicao >= 0 ? (
            <p className="text-sm text-white">
              Você está em <span className="font-bold text-brand">#{minhaPosicao + 1}º</span> com{' '}
              <span className="font-bold text-brand">{meuXpNoRanking} XP</span>
              {mostrarXpTemporada ? ' na temporada' : ' no total'}
            </p>
          ) : (
            <p className="text-sm text-gray-300">Você está fora do top 50.</p>
          )}
        </div>
      )}

      {carregando ? (
        <p className="text-gray-500 text-sm text-center py-8 animate-pulse">A carregar ranking...</p>
      ) : erro ? (
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-center space-y-2">
          <p className="text-red-400 text-sm font-bold">{erro}</p>
          <button
            onClick={() => setTentativa((t) => t + 1)}
            className="text-xs text-brand font-bold underline"
          >
            Tentar novamente
          </button>
        </div>
      ) : ranking.length === 0 ? (
        <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-2">
          {semAmigos ? <Users className="icone text-3xl text-gray-600" aria-hidden="true" /> : <Trophy className="icone text-3xl text-gray-600" aria-hidden="true" />}
          {semAmigos ? (
            <>
              <p className="text-sm text-gray-400 font-bold">Você ainda não tem amigos no ranking.</p>
              <p className="text-xs text-gray-500">Adicione amigos para disputar com eles!</p>
              <button
                onClick={() => onNavigate && onNavigate('amigos', { abaAmigos: 'amigos' })}
                className="mt-1 bg-brand text-black text-xs font-bold px-4 py-2 rounded-xl"
              >
                Adicionar amigos
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-gray-400 font-bold">Ainda não há guerreiros no ranking.</p>
              <p className="text-xs text-gray-500">Seja o primeiro a ganhar XP com um check-in de treino!</p>
            </>
          )}
        </div>
      ) : (
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-1">
          {ranking.map((d, i) => {
            const isMe = d.id === user?.uid
            const rpg = calcularProgressoRPG(d.xp || 0)
            const corNick = corNickname(d)
            // Título equipado da Loja (ou do nível, se nenhum): sem isso,
            // o ranking mostrava o título do nível mesmo para quem tinha
            // comprado um título — igual ao bug do nick na Home.
            const tituloEquipado = itemEquipadoPorTipo(d, 'titulo')
            const tituloExibido = tituloEquipado ? tituloEquipado.nome : rpg.titulo
            const temaEquipado = itemEquipadoPorTipo(d, 'tema')
            const corTitulo = tituloEquipado ? tituloEquipado.cor : (temaEquipado ? temaEquipado.cor : null)
            const posicao = i + 1
            const medalha =
              posicao === 1 ? 'text-yellow-400' : posicao === 2 ? 'text-gray-300' : posicao === 3 ? 'text-orange-400' : 'text-gray-500'
            const xpExibido = mostrarXpTemporada ? d.xpTemporada || 0 : d.xp || 0
            // Tocar na linha abre o perfil: o próprio vai para o Perfil
            // (editável); os outros, para o perfil público (só leitura).
            const abrirPerfil = () => {
              if (onNavigate) {
                if (isMe) onNavigate('perfil')
                else onNavigate('perfil-publico', { id: d.id, origem: 'ranking' })
              }
            }
            return (
              <div
                key={d.id || i}
                onClick={abrirPerfil}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter') abrirPerfil() }}
                // content-visibility: pula a renderização das linhas
                // fora da tela numa lista longa; a altura reservada é
                // a de uma linha comum (~60px) e o navegador lembra a
                // real depois da primeira renderização.
                className={`flex items-center gap-3 p-2 rounded-lg border cursor-pointer hover:border-brand/50 transition-colors [content-visibility:auto] [contain-intrinsic-size:auto_60px] ${
                  isMe ? 'bg-brand/10 border-brand/50' : 'bg-gray-900/40 border-gray-800'
                }`}
              >
                <span className={`w-7 text-center font-bold text-sm ${medalha}`}>
                  {posicao <= 3 ? <Medal className="icone" aria-hidden="true" /> : `#${posicao}`}
                </span>
                <Avatar photoURL={d.photoURL} nome={nomeExibicao(d)} size="sm" frame={itemEquipadoPorTipo(d, "moldura")} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    <span style={corNick ? { color: corNick } : undefined}>@{nomeExibicao(d)}</span>
                    {isMe && <span className="text-brand ml-1 text-xs">(Você)</span>}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    Nível {rpg.nivel} <span className={corTitulo ? '' : rpg.titleColor} style={corTitulo ? { color: corTitulo } : undefined}>• {tituloExibido}</span>
                  </p>
                  {/* Liga mensal do próprio usuário (XP do mês corrente) */}
                  {isMe && (
                    <div className="mt-1">
                      <LigaBadge xpMensal={(d.mesXp ?? d.mesMensal) === currentMonthKey() ? d.xpMensal || 0 : 0} />
                    </div>
                  )}
                </div>
                <span className="text-brand font-bold text-sm whitespace-nowrap">
                  {xpExibido} XP
                </span>
                <ChevronRight className="icone text-xs text-gray-600 shrink-0" aria-hidden="true" />
              </div>
            )
          })}
        </div>
      )}

      {/* RANKING DO MÊS ANTERIOR — snapshot arquivado em rankings_mensais/{AAAA-MM} */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <div className="space-y-1">
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <History className="icone text-brand" aria-hidden="true" /> Ranking do mês anterior
          </h3>
          <p className="text-xs text-gray-400">
            Quem terminou o mês passado no topo. O ranking do mês é arquivado automaticamente na virada do mês.
          </p>
        </div>

        {carregandoMesAnterior ? (
          <p className="text-gray-500 text-sm text-center py-6 animate-pulse">A carregar mês anterior...</p>
        ) : topMesAnterior.length === 0 ? (
          <div className="bg-gray-900/40 p-6 rounded-xl border border-gray-800 text-center space-y-2">
            <Trophy className="icone text-3xl text-gray-600" aria-hidden="true" />
            <p className="text-sm text-gray-400 font-bold">{mesAnterior ? 'Nenhum amigo no ranking do mês anterior.' : 'Ainda não há mês anterior registrado.'}</p>
            <p className="text-xs text-gray-500">
              {mesAnterior
                ? 'Seus amigos não entraram no top do mês passado.'
                : 'O ranking de cada mês é arquivado na virada do mês. Quando o mês atual terminar, o vencedor aparecerá aqui.'}
            </p>
          </div>
        ) : (
          <>
            <p className="text-xs text-gray-400">
              Resultado de <span className="text-white font-bold">{mesAnterior.mesLabel || mesAnterior.mes}</span>
            </p>

            {/* Vencedor em destaque */}
            {(() => {
              const vencedor = topMesAnterior[0]
              const isMe = vencedor.uid === user?.uid
              const corNickVencedor = corNickname(vencedor)
              const abrirPerfilVencedor = () => {
                if (!onNavigate) return
                if (isMe) onNavigate('perfil')
                else onNavigate('perfil-publico', { id: vencedor.uid, origem: 'ranking' })
              }
              return (
                <div
                  onClick={abrirPerfilVencedor}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') abrirPerfilVencedor() }}
                  className="bg-gradient-to-r from-yellow-500/20 via-brand/10 to-yellow-500/20 p-4 rounded-xl border border-yellow-500/40 flex items-center gap-3 cursor-pointer hover:border-yellow-400 transition-colors"
                >
                  <span className="text-yellow-400 text-2xl">
                    <Crown className="icone" aria-hidden="true" />
                  </span>
                  <Avatar photoURL={vencedor.photoURL} nome={nomeExibicao(vencedor)} size="md" frame={itemEquipadoPorTipo(vencedor, 'moldura')} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold text-yellow-400 uppercase tracking-wider">
                      Vencedor de {mesAnterior.mesLabel || mesAnterior.mes}
                    </p>
                    <p className="text-sm font-bold text-white truncate">
                      <span style={corNickVencedor ? { color: corNickVencedor } : undefined}>@{nomeExibicao(vencedor)}</span>
                      {isMe && <span className="text-brand ml-1 text-xs">(Você)</span>}
                    </p>
                  </div>
                  <span className="text-brand font-bold text-sm whitespace-nowrap">{vencedor.xp} XP</span>
                  <ChevronRight className="icone text-xs text-gray-600 shrink-0" aria-hidden="true" />
                </div>
              )
            })()}

            {/* Lista do mês anterior (top 10 do snapshot, sem o vencedor — ele já está no cartão acima) */}
            <div className="space-y-1">
              {topMesAnterior.slice(1, LIMITE_EXIBICAO + 1).map((d, i) => {
                const isMe = d.uid === user?.uid
                const corNick = corNickname(d)
                const posicao = i + 2
                const medalha =
                  posicao === 1 ? 'text-yellow-400' : posicao === 2 ? 'text-gray-300' : posicao === 3 ? 'text-orange-400' : 'text-gray-500'
                const abrirPerfil = () => {
                  if (!onNavigate) return
                  if (isMe) onNavigate('perfil')
                  else onNavigate('perfil-publico', { id: d.uid, origem: 'ranking' })
                }
                return (
                  <div
                    key={d.uid || i}
                    onClick={abrirPerfil}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter') abrirPerfil() }}
                    className={`flex items-center gap-3 p-2 rounded-lg border cursor-pointer hover:border-brand/50 transition-colors ${
                      isMe ? 'bg-brand/10 border-brand/50' : 'bg-gray-900/40 border-gray-800'
                    }`}
                  >
                    <span className={`w-7 text-center font-bold text-sm ${medalha}`}>
                      {posicao <= 3 ? <Medal className="icone" aria-hidden="true" /> : `#${posicao}`}
                    </span>
                    <Avatar photoURL={d.photoURL} nome={nomeExibicao(d)} size="sm" frame={itemEquipadoPorTipo(d, "moldura")} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        <span style={corNick ? { color: corNick } : undefined}>@{nomeExibicao(d)}</span>
                        {isMe && <span className="text-brand ml-1 text-xs">(Você)</span>}
                      </p>
                    </div>
                    <span className="text-brand font-bold text-sm whitespace-nowrap">{d.xp} XP</span>
                    <ChevronRight className="icone text-xs text-gray-600 shrink-0" aria-hidden="true" />
                  </div>
                )
              })}
              {topMesAnterior.length > LIMITE_EXIBICAO + 1 && (
                <p className="text-[11px] text-gray-500 text-center pt-1">
                  E mais {topMesAnterior.length - LIMITE_EXIBICAO - 1} guerreiros no ranking de {mesAnterior.mesLabel || mesAnterior.mes}.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
