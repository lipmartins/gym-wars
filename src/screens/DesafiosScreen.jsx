import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { buscarUsuariosPorListaIds, nomeExibicao } from '../utils/firestoreHelpers'
import { diasDaSemana, lerDesafioSemana, semanaAnteriorId, semanaId } from '../utils/desafios'
import { BONUS_DIA_PERFEITO_XP, CHECKIN_XP, METAS, MISSAO_XP, todayISO } from '../lib/constants'
import { corNickname, itemEquipadoPorTipo } from '../utils/loja'
import Avatar from '../components/Avatar'
import { ArrowLeft, CalendarDays, Crown, Dumbbell, RotateCw, Trophy, User } from 'lucide-react'

// Desafios semanais entre você e seus amigos (segunda a domingo).
// Os totais são acumulados no documento da semana em `desafios_semanais`
// a cada check-in (+50 XP) e a cada meta concluída (XP da meta).

function parseISO(iso) {
  const [ano, mes, dia] = iso.split('-').map(Number)
  return new Date(ano, mes - 1, dia)
}

function formatarBR(iso) {
  return iso.split('-').reverse().join('/')
}

export default function DesafiosScreen({ onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const [participantes, setParticipantes] = useState([])
  const [meuRegistroSemana, setMeuRegistroSemana] = useState({ checkins: 0, xp: 0 })
  const [vencedorAnterior, setVencedorAnterior] = useState(null)
  const [semDadosAnteriores, setSemDadosAnteriores] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [tentativa, setTentativa] = useState(0)

  const hoje = new Date()
  const idSemana = semanaId(hoje)
  const dias = diasDaSemana(hoje)
  const inicioBR = formatarBR(dias[0])
  const fimBR = formatarBR(dias[6])

  const hojeMeiaNoite = new Date()
  hojeMeiaNoite.setHours(0, 0, 0, 0)
  const diasRestantes = Math.max(0, Math.round((parseISO(dias[6]) - hojeMeiaNoite) / 86400000))
  const textoDiasRestantes =
    diasRestantes === 0
      ? 'Hoje é o último dia da semana!'
      : diasRestantes === 1
        ? 'Falta 1 dia para a semana terminar.'
        : `Faltam ${diasRestantes} dias para a semana terminar.`

  useEffect(() => {
    let cancelado = false

    async function carregar() {
      if (!user?.uid) {
        setCarregando(false)
        return
      }
      setCarregando(true)
      setErro(null)
      try {
        const [docAtual, docAnterior] = await Promise.all([
          lerDesafioSemana(idSemana),
          lerDesafioSemana(semanaAnteriorId(hoje)),
        ])
        if (cancelado) return

        const ids = [user.uid, ...((usuarioDados?.amigos) || [])]
        const unicos = [...new Set(ids)].slice(0, 30)
        const usuarios = await buscarUsuariosPorListaIds(unicos)
        if (cancelado) return
        const porId = new Map(usuarios.map((u) => [u.id, u]))
        // Garante o usuário logado na lista mesmo se a busca não o trouxer
        if (!porId.has(user.uid) && usuarioDados) {
          porId.set(user.uid, { id: user.uid, ...usuarioDados })
        }

        const regs = docAtual?.participantes || {}
        setMeuRegistroSemana({
          checkins: regs[user.uid]?.checkins || 0,
          xp: regs[user.uid]?.xp || 0,
        })
        setParticipantes(
          [...porId.values()].map((u) => ({
            id: u.id,
            nome: nomeExibicao(u),
            nickname: u.nickname,
            photoURL: u.photoURL,
            checkins: regs[u.id]?.checkins || 0,
            xp: regs[u.id]?.xp || 0,
          }))
        )

        // Vencedor da semana passada: mais check-ins, desempate por mais XP
        const regsAnt = docAnterior?.participantes || {}
        const entradas = Object.entries(regsAnt)
        if (entradas.length === 0) {
          setVencedorAnterior(null)
          setSemDadosAnteriores(true)
        } else {
          const ordenados = entradas.sort(
            (a, b) => (b[1].checkins || 0) - (a[1].checkins || 0) || (b[1].xp || 0) - (a[1].xp || 0)
          )
          const [uidVencedor, totais] = ordenados[0]
          if ((totais.checkins || 0) === 0 && (totais.xp || 0) === 0) {
            setVencedorAnterior(null)
            setSemDadosAnteriores(true)
          } else {
            const dadosVencedor =
              porId.get(uidVencedor) || (await buscarUsuariosPorListaIds([uidVencedor]))[0] || null
            if (cancelado) return
            setVencedorAnterior({
              ...(dadosVencedor || { id: uidVencedor }),
              checkins: totais.checkins || 0,
              xp: totais.xp || 0,
            })
            setSemDadosAnteriores(false)
          }
        }
      } catch (err) {
        console.error('Erro ao carregar desafios semanais:', err)
        if (!cancelado) setErro('Não foi possível carregar os desafios. Tente novamente.')
      } finally {
        if (!cancelado) setCarregando(false)
      }
    }

    carregar()
    return () => {
      cancelado = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tentativa])

  // Sua pontuação de HOJE, derivada do próprio perfil: check-in,
  // metas concluídas hoje, bônus Dia Perfeito e missão do dia.
  const hojeISO = todayISO()
  const xpHoje =
    (usuarioDados?.dataUltimoCheckin === hojeISO ? CHECKIN_XP : 0) +
    (usuarioDados?.dataUltimaAtividade === hojeISO && Array.isArray(usuarioDados?.metasConcluidasHoje)
      ? usuarioDados.metasConcluidasHoje.reduce(
          (soma, id) => soma + (METAS.find((m) => m.id === id)?.xp || 0),
          0
        )
      : 0) +
    (usuarioDados?.bonusDiaPerfeitoEm === hojeISO ? BONUS_DIA_PERFEITO_XP : 0) +
    (usuarioDados?.missaoConcluidaEm === hojeISO ? MISSAO_XP : 0)
  const checkinHoje = usuarioDados?.dataUltimoCheckin === hojeISO

  const ninguemPontuou =
    participantes.length === 0 ||
    participantes.every((p) => (p.checkins || 0) === 0 && (p.xp || 0) === 0)
  const porCheckins = [...participantes].sort((a, b) => (b.checkins || 0) - (a.checkins || 0))
  const porXp = [...participantes].sort((a, b) => (b.xp || 0) - (a.xp || 0))

  return (
    <section className="space-y-5 fade-in">
      <button
        onClick={() => onNavigate('perfil')}
        className="text-xs text-gray-400 hover:text-white font-bold flex items-center gap-1 cursor-pointer"
      >
        <ArrowLeft className="icone" aria-hidden="true" /> Voltar para o perfil
      </button>

      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-1">
        <h2 className="font-bold text-base text-white flex items-center gap-2">
          <CalendarDays className="icone text-brand" aria-hidden="true" /> Desafios Semanais
        </h2>
        <p className="text-xs text-gray-400">
          Semana de {inicioBR} a {fimBR} — {textoDiasRestantes}
        </p>
        <p className="text-xs text-gray-400">
          Dispute com seus amigos quem treina mais e ganha mais XP na semana. Cada check-in vale 50 XP e cada meta concluída soma o XP da meta.
        </p>
      </div>

      {carregando ? (
        <p className="text-gray-500 text-sm text-center py-8 animate-pulse">A carregar desafios...</p>
      ) : erro ? (
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-center space-y-2">
          <p className="text-red-400 text-sm font-bold">{erro}</p>
          <button
            onClick={() => setTentativa((t) => t + 1)}
            className="text-xs text-brand font-bold underline cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      ) : (
        <>
          <div className="flex justify-end">
            <button
              onClick={() => setTentativa((t) => t + 1)}
              className="text-xs font-bold bg-cardBg border border-gray-800 text-white px-3 py-2 rounded-lg hover:border-brand/50 transition-colors cursor-pointer flex items-center gap-2"
            >
              <RotateCw className="icone text-brand" aria-hidden="true" /> Atualizar
            </button>
          </div>

          {/* Sua pontuação: hoje e na semana, sempre visível (antes só
              aparecia dentro dos rankings, e sumia se ninguém pontuou) */}
          <div className="bg-brand/10 border border-brand/40 rounded-xl p-4 space-y-2">
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <User className="icone text-brand" aria-hidden="true" /> Sua pontuação
            </h3>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-800">
                <p className="text-[11px] text-gray-400 font-bold uppercase">Hoje</p>
                <p className="text-base font-bold text-brand">{xpHoje} XP</p>
                <p className="text-[11px] text-gray-400">{checkinHoje ? 'Check-in feito ✓' : 'Sem check-in ainda'}</p>
              </div>
              <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-800">
                <p className="text-[11px] text-gray-400 font-bold uppercase">Na semana</p>
                <p className="text-base font-bold text-brand">{meuRegistroSemana.xp} XP</p>
                <p className="text-[11px] text-gray-400">
                  {meuRegistroSemana.checkins} check-in{meuRegistroSemana.checkins === 1 ? '' : 's'}
                </p>
              </div>
            </div>
          </div>

          {ninguemPontuou ? (
            <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-2">
              <Dumbbell className="icone text-3xl text-gray-600" aria-hidden="true" />
              <p className="text-sm text-gray-400 font-bold">Ninguém pontuou ainda esta semana. Seja o primeiro!</p>
              <p className="text-xs text-gray-500">Faça um check-in de treino ou conclua uma meta para entrar no ranking.</p>
            </div>
          ) : (
            <>
              <RankingSemanal
                titulo="🏋️ Mais check-ins na semana"
                lista={porCheckins}
                valor={(p) => `${p.checkins || 0} check-in${(p.checkins || 0) === 1 ? '' : 's'}`}
                userUid={user?.uid}
              />
              <RankingSemanal
                titulo="⚡ Mais XP na semana"
                lista={porXp}
                valor={(p) => `${p.xp || 0} XP`}
                userUid={user?.uid}
              />
            </>
          )}

          <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <Trophy className="icone text-brand" aria-hidden="true" /> Vencedor da semana passada
            </h3>
            {semDadosAnteriores || !vencedorAnterior ? (
              <p className="text-xs text-gray-400">Semana passada sem participantes.</p>
            ) : (
              <div className="flex items-center gap-3 p-2 rounded-lg border bg-brand/10 border-brand/50">
                <Avatar photoURL={vencedorAnterior.photoURL} nome={nomeExibicao(vencedorAnterior)} size="sm" frame={itemEquipadoPorTipo(vencedorAnterior, 'moldura')} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    <span style={corNickname(vencedorAnterior) ? { color: corNickname(vencedorAnterior) } : undefined}>@{nomeExibicao(vencedorAnterior)}</span>
                    {vencedorAnterior.id === user?.uid && (
                      <span className="text-brand ml-1 text-xs">(Você)</span>
                    )}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    {vencedorAnterior.checkins} check-in{vencedorAnterior.checkins === 1 ? '' : 's'} •{' '}
                    {vencedorAnterior.xp} XP
                  </p>
                </div>
                <Crown className="icone text-yellow-400" aria-hidden="true" />
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}

function RankingSemanal({ titulo, lista, valor, userUid }) {
  return (
    <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-1">
      <h3 className="font-bold text-sm text-white mb-2">{titulo}</h3>
      {lista.map((p, i) => {
        const isMe = p.id === userUid
        const posicao = i + 1
        return (
          <div
            key={p.id || i}
            className={`flex items-center gap-3 p-2 rounded-lg border ${
              isMe ? 'bg-brand/10 border-brand/50' : 'bg-gray-900/40 border-gray-800'
            }`}
          >
            <span className="w-7 text-center font-bold text-sm text-gray-400">
              {posicao === 1 ? (
                <Crown className="icone text-yellow-400" aria-hidden="true" />
              ) : (
                `#${posicao}`
              )}
            </span>
            <Avatar photoURL={p.photoURL} nome={nomeExibicao(p)} size="sm" frame={itemEquipadoPorTipo(p, 'moldura')} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white truncate">
                <span style={corNickname(p) ? { color: corNickname(p) } : undefined}>@{nomeExibicao(p)}</span>
                {isMe && <span className="text-brand ml-1 text-xs">(Você)</span>}
              </p>
            </div>
            <span className="text-brand font-bold text-sm whitespace-nowrap">{valor(p)}</span>
          </div>
        )
      })}
    </div>
  )
}
