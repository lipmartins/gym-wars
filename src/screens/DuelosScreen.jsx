import React, { useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { buscarUsuariosPorListaIds, nomeExibicao } from '../utils/firestoreHelpers'
import { diasDaSemana, semanaId } from '../utils/desafios'
import {
  BONUS_VENCEDOR_DUELO,
  STATUS_DUELO,
  listarDuelosDoUsuario,
  responderDuelo,
  placarDuelo,
  encerrarDuelo,
  desafiarAmigo,
  processarDuelosVencidos,
} from '../utils/duelos'
import { corNickname, itemEquipadoPorTipo } from '../utils/loja'
import Avatar from '../components/Avatar'
import { ArrowLeft, Crown, Flag, Flame, HandFist, Handshake, History, Hourglass, MailOpen, RotateCw } from 'lucide-react'

// Duelos 1x1 semanais (segunda a domingo): quem ganhar mais XP na
// semana vence e leva +30 XP de bônus. O placar é lido de
// `desafios_semanais` (ver src/utils/duelos.js).

function formatarBR(iso) {
  return iso.split('-').reverse().join('/')
}

export default function DuelosScreen({ onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const toast = useToast()

  const [duelos, setDuelos] = useState([])
  const [usuarios, setUsuarios] = useState({})
  const [placares, setPlacares] = useState({})
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [tentativa, setTentativa] = useState(0)
  const [respondendoId, setRespondendoId] = useState(null)
  const [encerrando, setEncerrando] = useState(false)

  const hoje = new Date()
  const idSemanaAtual = semanaId(hoje)
  const dias = diasDaSemana(hoje)
  const inicioBR = formatarBR(dias[0])
  const fimBR = formatarBR(dias[6])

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
        let lista = await listarDuelosDoUsuario(user.uid)
        // Encerramento automático (17 dez 2026): duelo vencido encerra/
        // expira ao abrir a tela, sem botão manual; bônus pendente do
        // próprio usuário é resgatado. Se algo mudou, relê a lista.
        const resolvidos = await processarDuelosVencidos(user.uid, lista)
        if (resolvidos > 0) lista = await listarDuelosDoUsuario(user.uid)
        if (cancelado) return
        setDuelos(lista)

        // Dados dos oponentes (nome, nickname, foto)
        const oponentes = [...new Set(lista.map((d) =>
          d.desafiadorUid === user.uid ? d.desafiadoUid : d.desafiadorUid
        ))]
        const dados = await buscarUsuariosPorListaIds(oponentes)
        if (cancelado) return
        const mapa = {}
        dados.forEach((u) => { mapa[u.id] = u })
        if (usuarioDados) mapa[user.uid] = { id: user.uid, ...usuarioDados }
        setUsuarios(mapa)

        // Placar dos duelos aceitos da semana atual
        const ativos = lista.filter(
          (d) => d.status === STATUS_DUELO.ACEITO && d.semanaId === idSemanaAtual
        )
        const placaresNovos = {}
        await Promise.all(
          ativos.map(async (d) => {
            placaresNovos[d.id] = await placarDuelo(d)
          })
        )
        if (cancelado) return
        setPlacares(placaresNovos)
      } catch (err) {
        console.error('Erro ao carregar duelos:', err)
        if (!cancelado) setErro('Não foi possível carregar os duelos. Tente novamente.')
      } finally {
        if (!cancelado) setCarregando(false)
      }
    }

    carregar()
    return () => { cancelado = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tentativa])

  // Placar AO VIVO: escuta o documento da semana em desafios_semanais
  // e recalcula o placar dos duelos ativos a cada mudança (antes era
  // uma leitura única na abertura da tela — o placar nunca andava
  // com a tela aberta).
  const duelosAtivosKey = duelos
    .filter((d) => d.status === STATUS_DUELO.ACEITO && d.semanaId === idSemanaAtual)
    .map((d) => `${d.id}:${d.desafiadorUid}:${d.desafiadoUid}`)
    .join(',')
  useEffect(() => {
    if (!duelosAtivosKey) return undefined
    const ativos = duelosAtivosKey.split(',').map((parte) => {
      const [id, desafiadorUid, desafiadoUid] = parte.split(':')
      return { id, desafiadorUid, desafiadoUid }
    })
    const cancelar = onSnapshot(
      doc(db, 'desafios_semanais', idSemanaAtual),
      (snap) => {
        const participantes = snap.exists() ? snap.data().participantes || {} : {}
        const novos = {}
        for (const d of ativos) {
          const xpDesafiador = participantes[d.desafiadorUid]?.xp || 0
          const xpDesafiado = participantes[d.desafiadoUid]?.xp || 0
          novos[d.id] = {
            semanaId: idSemanaAtual,
            xpDesafiador,
            xpDesafiado,
            checkinsDesafiador: participantes[d.desafiadorUid]?.checkins || 0,
            checkinsDesafiado: participantes[d.desafiadoUid]?.checkins || 0,
            liderUid:
              xpDesafiador === xpDesafiado
                ? null
                : xpDesafiador > xpDesafiado
                  ? d.desafiadorUid
                  : d.desafiadoUid,
          }
        }
        setPlacares((anteriores) => ({ ...anteriores, ...novos }))
      },
      (err) => console.error('Erro ao escutar placar dos duelos:', err)
    )
    return cancelar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duelosAtivosKey, idSemanaAtual])

  const nomeDe = (uid) => {
    if (uid === user?.uid) return nomeExibicao(usuarioDados)
    const u = usuarios[uid]
    return nomeExibicao(u)
  }

  const handleResponder = async (duelo, aceitar) => {
    setRespondendoId(duelo.id)
    const resultado = await responderDuelo(duelo.id, user.uid, aceitar)
    setRespondendoId(null)
    if (!resultado.sucesso) {
      toast.showToast(resultado.erro || 'Erro ao responder o desafio.', 'error')
      return
    }
    toast.showToast(
      aceitar ? 'Duelo aceito! Que vença o melhor.' : 'Duelo recusado.',
      aceitar ? 'success' : 'info'
    )
    setTentativa((t) => t + 1)
  }

  // Encerra os duelos aceitos de semanas já terminadas (define o
  // vencedor e concede o bônus). Normalmente roda quando a semana vira.
  const handleEncerrarSemanaPassada = async () => {
    const paraEncerrar = duelos.filter(
      (d) => d.status === STATUS_DUELO.ACEITO && d.semanaId !== idSemanaAtual
    )
    if (paraEncerrar.length === 0) return
    setEncerrando(true)
    let encerrados = 0
    let ultimoErro = null
    for (const d of paraEncerrar) {
      const resultado = await encerrarDuelo(d.id, user.uid)
      if (resultado.sucesso) encerrados += 1
      else if (resultado.erro) ultimoErro = resultado.erro
    }
    setEncerrando(false)
    if (encerrados === 0) {
      toast.showToast(ultimoErro || 'Nenhum duelo pôde ser encerrado.', 'error')
    } else {
      toast.showToast(
        encerrados === 1 ? 'Duelo encerrado! Confira o histórico.' : `${encerrados} duelos encerrados! Confira o histórico.`,
        'success'
      )
    }
    setTentativa((t) => t + 1)
  }

  // Re-desafiar após recusa (só quem desafiou, na mesma semana).
  const [redesafiandoId, setRedesafiandoId] = useState(null)
  const handleRedesafiar = async (duelo) => {
    setRedesafiandoId(duelo.id)
    const resultado = await desafiarAmigo(user.uid, duelo.desafiadoUid)
    setRedesafiandoId(null)
    if (!resultado.sucesso) {
      toast.showToast(resultado.erro || 'Erro ao desafiar novamente.', 'error')
      return
    }
    toast.showToast('Desafio reenviado! ⚔️', 'success')
    setTentativa((t) => t + 1)
  }

  const convitesPendentes = duelos.filter(
    (d) => d.status === STATUS_DUELO.PENDENTE && d.desafiadoUid === user?.uid && d.semanaId === idSemanaAtual
  )
  const aguardandoResposta = duelos.filter(
    (d) => d.status === STATUS_DUELO.PENDENTE && d.desafiadorUid === user?.uid && d.semanaId === idSemanaAtual
  )
  const expirados = duelos.filter((d) => d.status === STATUS_DUELO.EXPIRADO)
  const duelosAtivos = duelos.filter(
    (d) => d.status === STATUS_DUELO.ACEITO && d.semanaId === idSemanaAtual
  )
  const duelosAntigosAceitos = duelos.filter(
    (d) => d.status === STATUS_DUELO.ACEITO && d.semanaId !== idSemanaAtual
  )
  const historico = duelos.filter((d) => d.status === STATUS_DUELO.ENCERRADO)
  const recusados = duelos.filter((d) => d.status === STATUS_DUELO.RECUSADO)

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
          <HandFist className="icone text-brand" aria-hidden="true" /> Duelos 1x1
        </h2>
        <p className="text-xs text-gray-400">
          Semana de {inicioBR} a {fimBR} — quem ganhar mais XP na semana vence o duelo e leva +{BONUS_VENCEDOR_DUELO} XP de bônus.
        </p>
        <p className="text-xs text-gray-400">
          Desafie um amigo na aba Amigos e acompanhe o placar aqui em tempo real.
        </p>
      </div>

      {carregando ? (
        <p className="text-gray-500 text-sm text-center py-8 animate-pulse">A carregar duelos...</p>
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
          <div className="flex justify-end gap-2">
            {duelosAntigosAceitos.length > 0 && (
              <button
                onClick={handleEncerrarSemanaPassada}
                disabled={encerrando}
                className="text-xs font-bold bg-brand text-black px-3 py-2 rounded-lg hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                <Flag className="icone" aria-hidden="true" />
                {encerrando ? 'Encerrando...' : `Encerrar duelos da semana passada (${duelosAntigosAceitos.length})`}
              </button>
            )}
            <button
              onClick={() => setTentativa((t) => t + 1)}
              className="text-xs font-bold bg-cardBg border border-gray-800 text-white px-3 py-2 rounded-lg hover:border-brand/50 transition-colors cursor-pointer flex items-center gap-2"
            >
              <RotateCw className="icone text-brand" aria-hidden="true" /> Atualizar
            </button>
          </div>

          {convitesPendentes.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-bold text-brand text-xs flex items-center gap-1">
                <MailOpen className="icone" aria-hidden="true" /> Convites para duelar ({convitesPendentes.length})
              </h3>
              {convitesPendentes.map((d) => (
                <div key={d.id} className="bg-cardBg p-3 rounded-xl border border-brand/50 space-y-2">
                  <div className="flex items-center gap-3">
                    <Avatar photoURL={usuarios[d.desafiadorUid]?.photoURL} nome={nomeDe(d.desafiadorUid)} size="sm" frame={itemEquipadoPorTipo(usuarios[d.desafiadorUid], 'moldura')} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        <span style={corNickname(usuarios[d.desafiadorUid]) ? { color: corNickname(usuarios[d.desafiadorUid]) } : undefined}>{nomeDe(d.desafiadorUid)}</span> te desafiou!
                      </p>
                      <p className="text-[10px] text-gray-400">
                        Quem ganhar mais XP nesta semana vence e leva +{BONUS_VENCEDOR_DUELO} XP.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleResponder(d, true)}
                      disabled={respondendoId === d.id}
                      className="flex-1 bg-brand text-black font-bold text-xs px-3 py-2 rounded-lg hover:opacity-90 disabled:opacity-50"
                    >
                      {respondendoId === d.id ? 'Respondendo...' : 'Aceitar duelo'}
                    </button>
                    <button
                      onClick={() => handleResponder(d, false)}
                      disabled={respondendoId === d.id}
                      className="flex-1 bg-gray-800 text-gray-300 border border-gray-700 font-bold text-xs px-3 py-2 rounded-lg hover:text-white disabled:opacity-50"
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {duelosAtivos.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-bold text-gray-300 text-xs flex items-center gap-1">
                <Flame className="icone" aria-hidden="true" /> Duelos ativos desta semana
              </h3>
              {duelosAtivos.map((d) => {
                const placar = placares[d.id]
                const xpEu = d.desafiadorUid === user?.uid
                  ? placar?.xpDesafiador ?? 0
                  : placar?.xpDesafiado ?? 0
                const xpOponente = d.desafiadorUid === user?.uid
                  ? placar?.xpDesafiado ?? 0
                  : placar?.xpDesafiador ?? 0
                const total = xpEu + xpOponente
                const pctEu = total > 0 ? Math.round((xpEu / total) * 100) : 50
                const liderUid = placar?.liderUid || null
                const oponenteUid = d.desafiadorUid === user?.uid ? d.desafiadoUid : d.desafiadorUid
                return (
                  <div key={d.id} className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <LadoPlacar
                        uid={user.uid}
                        nome="Você"
                        fotoURL={usuarioDados?.photoURL}
                        frame={itemEquipadoPorTipo(usuarioDados, 'moldura')}
                        corNick={corNickname(usuarioDados)}
                        xp={xpEu}
                        lider={liderUid === user?.uid}
                      />
                      <span className="text-gray-500 font-bold text-xs shrink-0">VS</span>
                      <LadoPlacar
                        uid={oponenteUid}
                        nome={nomeDe(oponenteUid)}
                        fotoURL={usuarios[oponenteUid]?.photoURL}
                        frame={itemEquipadoPorTipo(usuarios[oponenteUid], 'moldura')}
                        corNick={corNickname(usuarios[oponenteUid])}
                        xp={xpOponente}
                        lider={liderUid === oponenteUid}
                      />
                    </div>
                    <div className="h-2.5 rounded-full bg-gray-800 overflow-hidden flex">
                      <div className="h-full bg-brand transition-all" style={{ width: `${pctEu}%` }} />
                      <div className="h-full bg-sky-400 transition-all" style={{ width: `${100 - pctEu}%` }} />
                    </div>
                    <p className="text-[11px] text-gray-400 text-center">
                      {liderUid === null
                        ? 'Empate por enquanto — treine para sair na frente!'
                        : `${nomeDe(liderUid) === 'Você' ? 'Você está' : `${nomeDe(liderUid)} está`} na frente. O vencedor leva +${BONUS_VENCEDOR_DUELO} XP no fim da semana.`}
                    </p>
                  </div>
                )
              })}
            </div>
          )}

          {aguardandoResposta.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-bold text-yellow-400 text-xs flex items-center gap-1">
                <Hourglass className="icone" aria-hidden="true" /> Aguardando resposta
              </h3>
              {aguardandoResposta.map((d) => (
                <div key={d.id} className="flex items-center gap-3 bg-cardBg p-3 rounded-xl border border-gray-800">
                  <Avatar photoURL={usuarios[d.desafiadoUid]?.photoURL} nome={nomeDe(d.desafiadoUid)} size="sm" frame={itemEquipadoPorTipo(usuarios[d.desafiadoUid], 'moldura')} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      Você desafiou <span style={corNickname(usuarios[d.desafiadoUid]) ? { color: corNickname(usuarios[d.desafiadoUid]) } : undefined}>{nomeDe(d.desafiadoUid)}</span>
                    </p>
                    <p className="text-[10px] text-gray-400">Aguardando {nomeDe(d.desafiadoUid) === 'Você' ? 'resposta' : 'a resposta'}...</p>
                  </div>
                  <span className="text-[10px] font-semibold bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 px-2.5 py-1 rounded-md shrink-0">Pendente</span>
                </div>
              ))}
            </div>
          )}

          {duelos.length === 0 && (
            <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-2">
              <HandFist className="icone text-3xl text-gray-600" aria-hidden="true" />
              <p className="text-sm text-gray-400 font-bold">Você ainda não tem duelos.</p>
              <p className="text-xs text-gray-500">Vá até a aba Amigos, toque em Desafiar e dispute quem ganha mais XP na semana!</p>
              <button
                onClick={() => onNavigate('amigos', { abaAmigos: 'amigos' })}
                className="mt-1 bg-brand text-black font-bold text-xs px-4 py-2 rounded-lg hover:opacity-90"
              >
                Ver meus amigos
              </button>
            </div>
          )}

          {historico.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-bold text-gray-300 text-xs flex items-center gap-1">
                <History className="icone" aria-hidden="true" /> Histórico
              </h3>
              {historico.map((d) => {
                const oponenteUid = d.desafiadorUid === user?.uid ? d.desafiadoUid : d.desafiadorUid
                const venci = d.vencedorUid === user?.uid
                const empate = d.vencedorUid === null
                return (
                  <div key={d.id} className="flex items-center gap-3 bg-cardBg p-3 rounded-xl border border-gray-800">
                    <Avatar photoURL={usuarios[oponenteUid]?.photoURL} nome={nomeDe(oponenteUid)} size="sm" frame={itemEquipadoPorTipo(usuarios[oponenteUid], 'moldura')} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        vs <span style={corNickname(usuarios[oponenteUid]) ? { color: corNickname(usuarios[oponenteUid]) } : undefined}>{nomeDe(oponenteUid)}</span>{' '}
                        <span className="text-[10px] text-gray-500 font-normal">
                          · semana de {formatarBR(d.semanaId)}
                        </span>
                      </p>
                      <p className="text-[10px] text-gray-400">
                        {empate
                          ? 'Empate — ninguém levou o bônus.'
                          : venci
                            ? `Você venceu e levou +${BONUS_VENCEDOR_DUELO} XP de bônus!`
                            : `${nomeDe(d.vencedorUid)} venceu o duelo.`}
                      </p>
                    </div>
                    {empate ? (
                      <Handshake className="icone text-gray-400" aria-hidden="true" />
                    ) : (
                      <Crown className={`icone ${venci ? 'text-yellow-400' : 'text-gray-500'}`} aria-hidden="true" />
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {expirados.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-bold text-gray-500 text-xs">Duelos expirados</h3>
              {expirados.map((d) => {
                const oponenteUid = d.desafiadorUid === user?.uid ? d.desafiadoUid : d.desafiadorUid
                return (
                  <div key={d.id} className="flex items-center gap-3 bg-cardBg p-3 rounded-xl border border-gray-800 opacity-70">
                    <Avatar photoURL={usuarios[oponenteUid]?.photoURL} nome={nomeDe(oponenteUid)} size="sm" frame={itemEquipadoPorTipo(usuarios[oponenteUid], 'moldura')} />
                    <p className="text-xs text-gray-400 truncate flex-1 min-w-0">
                      Duelo com <span style={corNickname(usuarios[oponenteUid]) ? { color: corNickname(usuarios[oponenteUid]) } : undefined}>{nomeDe(oponenteUid)}</span> expirou sem resposta
                      <span className="text-[10px] text-gray-500"> · semana de {formatarBR(d.semanaId)}</span>
                    </p>
                  </div>
                )
              })}
            </div>
          )}

          {recusados.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-bold text-gray-500 text-xs">Duelos recusados</h3>
              {recusados.map((d) => {
                const oponenteUid = d.desafiadorUid === user?.uid ? d.desafiadoUid : d.desafiadorUid
                return (
                  <div key={d.id} className="flex items-center gap-3 bg-cardBg p-3 rounded-xl border border-gray-800 opacity-70">
                    <Avatar photoURL={usuarios[oponenteUid]?.photoURL} nome={nomeDe(oponenteUid)} size="sm" frame={itemEquipadoPorTipo(usuarios[oponenteUid], 'moldura')} />
                    <p className="text-xs text-gray-400 truncate flex-1 min-w-0">
                      {d.desafiadorUid === user?.uid
                        ? <><span style={corNickname(usuarios[oponenteUid]) ? { color: corNickname(usuarios[oponenteUid]) } : undefined}>{nomeDe(oponenteUid)}</span> recusou seu duelo.</>
                        : <>Você recusou o duelo de <span style={corNickname(usuarios[oponenteUid]) ? { color: corNickname(usuarios[oponenteUid]) } : undefined}>{nomeDe(oponenteUid)}</span>.</>}
                    </p>
                    {d.desafiadorUid === user?.uid && d.semanaId === idSemanaAtual && (
                      <button
                        onClick={() => handleRedesafiar(d)}
                        disabled={redesafiandoId === d.id}
                        className="text-[11px] font-bold bg-red-500/20 text-red-400 border border-red-500/40 px-2.5 py-1.5 rounded-lg hover:bg-red-500/30 disabled:opacity-50 shrink-0"
                      >
                        {redesafiandoId === d.id ? 'Enviando...' : 'Desafiar de novo'}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function LadoPlacar({ nome, fotoURL, xp, lider, frame, corNick }) {
  return (
    <div className="flex flex-col items-center gap-1 flex-1 min-w-0">
      <div className="relative">
        <Avatar photoURL={fotoURL} nome={nome} size="sm" frame={frame} />
        {lider && (
          <Crown className="icone text-yellow-400 text-xs absolute -top-2 -right-1" aria-hidden="true" />
        )}
      </div>
      <p className="text-[11px] font-bold text-white truncate max-w-full" style={corNick ? { color: corNick } : undefined}>{nome}</p>
      <p className="text-xs font-bold text-brand">{xp} XP</p>
    </div>
  )
}
