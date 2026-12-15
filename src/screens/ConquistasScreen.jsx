import React, { useEffect, useMemo, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { doc, updateDoc, increment } from 'firebase/firestore'
import { db } from '../firebase'
import { todayISO } from '../lib/constants'
import { CONQUISTAS, gerarIdConquistas, filtrarConquistasValidas } from '../utils/rpg'
import { notificarConquista } from '../utils/notificacoes'
import { ArrowLeft, CircleCheck, Trophy } from 'lucide-react'
import Icone from '../components/Icone'

// Tela de conquistas (troféus): mostra as 8 conquistas do app,
// desbloqueia as que o usuário já atingiu, persiste no Firestore
// e anuncia cada conquista nova com um toast (uma vez por sessão).
export default function ConquistasScreen({ onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const { showToast } = useToast()
  const anunciadasRef = useRef(new Set())
  // Trava de ids com pagamento em andamento/já feito nesta sessão:
  // snapshots seguidos do perfil disparavam o efeito de novo antes de
  // `conquistas` atualizar, e cada disparo pagava +50 moedas outra vez.
  const emAndamentoRef = useRef(new Set())

  // metasConcluidasHoje só vale quando a última atividade foi hoje
  const metasDeHoje = useMemo(() => (
    usuarioDados?.dataUltimaAtividade === todayISO()
      ? (usuarioDados?.metasConcluidasHoje || [])
      : []
  ), [usuarioDados])

  const desbloqueadas = useMemo(() => gerarIdConquistas({
    streak: usuarioDados?.streak || 0,
    checkinsTotal: usuarioDados?.checkinsTotal || 0,
    xp: usuarioDados?.xp || 0,
    historicoFotos: usuarioDados?.historicoFotos || [],
    amigos: usuarioDados?.amigos || [],
    metasConcluidasHoje: metasDeHoje,
  }), [usuarioDados, metasDeHoje])

  const desbloqueadasSet = useMemo(() => new Set(desbloqueadas), [desbloqueadas])

  // Persiste as conquistas desbloqueadas e anuncia as novas.
  // Só escreve no Firestore quando há ids novos em relação ao salvo,
  // para não gerar loop de escrita.
  // M-11 (scan 10/12/2026): a tela só persiste o que gerarIdConquistas
  // calcula — e os ids já salvos passam por filtrarConquistasValidas,
  // para um id desconhecido/forjado que esteja no documento não ser
  // re-gravado nem mantido como conquista válida.
  useEffect(() => {
    if (!user?.uid || !usuarioDados) return

    const salvas = filtrarConquistasValidas(usuarioDados.conquistas)
    const novas = desbloqueadas.filter(
      (id) => !salvas.includes(id) && !emAndamentoRef.current.has(id)
    )
    if (novas.length === 0) return
    // Trava ANTES da escrita: qualquer snapshot que chegue enquanto a
    // escrita não volta enxerga os ids travados e não paga de novo.
    novas.forEach((id) => emAndamentoRef.current.add(id))

    const atualizadas = [...salvas, ...novas]
    // FUNC-3: cada conquista nova paga 50 moedas (SEM XP, para não
    // inflar ranking/ligas). Atômico: se a escrita falhar, as
    // conquistas não são persistidas, a trava é liberada e a próxima
    // tentativa tenta de novo sem duplicar — o pagamento só existe
    // junto com a conquista. Toast/notificação só APÓS salvar.
    updateDoc(doc(db, 'users', user.uid), {
      conquistas: atualizadas,
      moedas: increment(50 * novas.length),
    })
      .then(() => {
        novas.forEach((id) => {
          if (anunciadasRef.current.has(id)) return
          anunciadasRef.current.add(id)
          const conquista = CONQUISTAS.find((c) => c.id === id)
          if (conquista) showToast(`🏆 Conquista desbloqueada: ${conquista.nome}! +50 moedas`, 'success')
          // Notificação instantânea da conquista (fire-and-forget)
          notificarConquista(user.uid, id).catch((err) =>
            console.error('Erro ao notificar conquista:', err)
          )
        })
      })
      .catch((err) => {
        console.error('Erro ao salvar conquistas:', err)
        novas.forEach((id) => emAndamentoRef.current.delete(id))
      })
  }, [user?.uid, usuarioDados, desbloqueadas, showToast])

  if (!usuarioDados) {
    return (
      <section className="space-y-4 fade-in">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
          <p className="text-sm text-gray-400 text-center py-8 animate-pulse">A carregar suas conquistas...</p>
        </div>
      </section>
    )
  }

  return (
    <section className="space-y-5 fade-in">
      {/* Cabeçalho */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
        <h2 className="font-bold text-lg text-white flex items-center gap-2">
          <Trophy className="icone text-brand" aria-hidden="true" /> Conquistas
        </h2>
        <p className="text-sm text-gray-400">
          {desbloqueadas.length} de {CONQUISTAS.length} conquistas desbloqueadas
        </p>
        <div className="w-full bg-gray-800 h-2.5 rounded-full overflow-hidden">
          <div
            className="bg-brand h-full transition-all duration-500"
            style={{ width: `${(desbloqueadas.length / CONQUISTAS.length) * 100}%` }}
          ></div>
        </div>
      </div>

      {/* Lista de conquistas */}
      <div className="space-y-2">
        {CONQUISTAS.map((conquista) => {
          const desbloqueada = desbloqueadasSet.has(conquista.id)
          return (
            <div
              key={conquista.id}
              className={`bg-cardBg p-4 rounded-xl border border-gray-800 flex items-center gap-4 ${desbloqueada ? '' : 'opacity-50'}`}
            >
              <span className={`text-2xl w-10 text-center ${desbloqueada ? conquista.cor : 'text-gray-500'}`}>
                <Icone nome={desbloqueada ? conquista.icone : 'lock'} />
              </span>
              <div className="flex-1 min-w-0">
                <h3 className={`font-bold text-sm ${desbloqueada ? 'text-white' : 'text-gray-400'}`}>
                  {conquista.nome}
                </h3>
                <p className="text-xs text-gray-500">{conquista.descricao}</p>
              </div>
              {desbloqueada && (
                <span className="text-emerald-400 text-sm shrink-0">
                  <CircleCheck className="icone" aria-hidden="true" />
                </span>
              )}
            </div>
          )
        })}
      </div>

      {/* Voltar */}
      <button
        onClick={() => onNavigate && onNavigate('perfil')}
        className="w-full bg-gray-900/50 border border-gray-800 font-bold p-3 rounded-xl text-sm flex items-center justify-center gap-2 text-gray-200 hover:border-brand transition-colors"
      >
        <ArrowLeft className="icone text-brand" aria-hidden="true" /> Voltar para o perfil
      </button>
    </section>
  )
}
