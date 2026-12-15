import React, { useEffect, useState } from 'react'
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import {
  CHECKINS_PARA_RECOMPENSA_CONVITE,
  LIMITE_INDICACOES_PREMIADAS,
  RECOMPENSA_CONVITE_MOEDAS,
  linkConvite,
  resgatarBonusIndicado,
  resgatarRecompensaConvite,
} from '../utils/convites'
import { ArrowLeft, Check, Coins, Copy, UserPlus } from 'lucide-react'

// Símbolo do WhatsApp desenhado aqui mesmo (marca não existe no
// lucide e nada de CDN): balão de conversa preenchido com o telefone
// recortado na cor do fundo do botão.
function IconeWhatsApp() {
  return (
    <svg className="icone" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"
      />
      <path
        fill="#25d366"
        transform="translate(5.6 5.6) scale(0.54)"
        d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"
      />
    </svg>
  )
}

// Tela de convite com recompensa (Função 4).
//
// O link é `/?ref=<nickname>` — quem abre o link e cria a conta fica
// com `indicadoPor` gravado no perfil. Recompensas (100 moedas cada):
// (a) bônus próprio — quem foi indicado resgata após 3 check-ins em
// dias diferentes; (b) por indicação — cada indicado que completou 3
// dias de treino gera uma notificação (dados.tipo == 'indicacao') com
// botão de resgate, no máximo 10 indicações premiadas por conta. Os
// resgates são explícitos (nunca automáticos) e passam pelos carve-outs
// de moedasValido() nas regras.
export default function ConviteScreen({ onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const toast = useToast()
  const [copiado, setCopiado] = useState(false)
  const [resgatandoBonus, setResgatandoBonus] = useState(false)
  const [bonusResgatado, setBonusResgatado] = useState(false)
  // Notificações de indicação (as recompensas de quem indicou).
  const [indicacoes, setIndicacoes] = useState([])
  const [carregandoIndicacoes, setCarregandoIndicacoes] = useState(true)
  const [resgatandoIndicacao, setResgatandoIndicacao] = useState(null)
  const [indicacoesResgatadas, setIndicacoesResgatadas] = useState(new Set())

  const nickname = usuarioDados?.nickname || ''
  const link = linkConvite(nickname)
  const indicadoPor = usuarioDados?.indicadoPor || null
  const temBonusProprio =
    !!indicadoPor && usuarioDados?.bonusConviteRecebido !== true && (usuarioDados?.checkinsTotal || 0) >= CHECKINS_PARA_RECOMPENSA_CONVITE
  const convitesResgatados = new Set(
    Array.isArray(usuarioDados?.convitesResgatados) ? usuarioDados.convitesResgatados : []
  )

  // Lê as PRÓPRIAS notificações e filtra as de indicação (dados.tipo
  // == 'indicacao'). O filtro é no cliente: a consulta é só orderBy
  // criadoEm desc + limit 50, sem índice composto.
  useEffect(() => {
    if (!user?.uid) return
    let cancelado = false
    async function carregar() {
      setCarregandoIndicacoes(true)
      try {
        const q = query(
          collection(db, 'users', user.uid, 'notificacoes'),
          orderBy('criadoEm', 'desc'),
          limit(50)
        )
        const snap = await getDocs(q)
        if (cancelado) return
        const lista = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((n) => n?.dados && n.dados.tipo === 'indicacao' && n.dados.indicadoUid)
        setIndicacoes(lista)
      } catch (err) {
        console.error('Erro ao carregar indicações:', err)
        if (!cancelado) setIndicacoes([])
      } finally {
        if (!cancelado) setCarregandoIndicacoes(false)
      }
    }
    carregar()
    return () => { cancelado = true }
  }, [user?.uid])

  const handleCopiarLink = async () => {
    if (!nickname) return
    try {
      await navigator.clipboard.writeText(link)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
      toast.showToast('Link copiado!', 'success')
    } catch {
      toast.showToast('Não foi possível copiar o link.', 'error')
    }
  }

  const handleCompartilharWhatsApp = () => {
    if (!nickname) return
    const mensagem = `Treine comigo no Gym Wars! Crie sua conta pelo meu link e ganhe 100 moedas ao completar 3 dias de treino: ${link}`
    window.open(`https://wa.me/?text=${encodeURIComponent(mensagem)}`, '_blank', 'noopener,noreferrer')
  }

  const handleResgatarBonus = async () => {
    if (!user?.uid || resgatandoBonus) return
    setResgatandoBonus(true)
    const res = await resgatarBonusIndicado(user.uid)
    setResgatandoBonus(false)
    if (res.sucesso) {
      setBonusResgatado(true)
      toast.showToast(`+${RECOMPENSA_CONVITE_MOEDAS} moedas resgatadas!`, 'success')
    } else if (res.jaResgatado) {
      setBonusResgatado(true)
      toast.showToast(res.erro || 'Bônus já resgatado.', 'info')
    } else {
      toast.showToast(res.erro || 'Não foi possível resgatar.', 'error')
    }
  }

  const handleResgatarIndicacao = async (indicacao) => {
    const indicadoUid = indicacao?.dados?.indicadoUid
    if (!user?.uid || !indicadoUid || resgatandoIndicacao) return
    setResgatandoIndicacao(indicadoUid)
    const res = await resgatarRecompensaConvite(user.uid, indicadoUid)
    setResgatandoIndicacao(null)
    if (res.sucesso) {
      setIndicacoesResgatadas((atuais) => new Set(atuais).add(indicadoUid))
      toast.showToast(`+${RECOMPENSA_CONVITE_MOEDAS} moedas resgatadas!`, 'success')
    } else if (res.jaResgatado) {
      setIndicacoesResgatadas((atuais) => new Set(atuais).add(indicadoUid))
      toast.showToast(res.erro || 'Recompensa já resgatada.', 'info')
    } else {
      toast.showToast(res.erro || 'Não foi possível resgatar.', 'error')
    }
  }

  const indicacoesPendentes = indicacoes.filter(
    (n) => !convitesResgatados.has(n.dados.indicadoUid) && !indicacoesResgatadas.has(n.dados.indicadoUid)
  )

  return (
    <section className="space-y-5 fade-in">
      <button
        onClick={() => onNavigate && onNavigate('perfil')}
        className="text-xs font-bold text-brand flex items-center gap-1.5 hover:underline cursor-pointer"
      >
        <ArrowLeft className="icone" aria-hidden="true" /> Voltar ao perfil
      </button>

      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h2 className="font-bold text-brand text-base flex items-center gap-2">
          <UserPlus className="icone" aria-hidden="true" /> Convidar amigos
        </h2>
        <p className="text-xs text-gray-400 leading-relaxed">
          Convide amigos para o Gym Wars: quem entra pelo seu link ganha {RECOMPENSA_CONVITE_MOEDAS} moedas
          ao completar 3 dias de treino — e você ganha {RECOMPENSA_CONVITE_MOEDAS} moedas por cada amigo que completar 3 dias de treino.
        </p>
        <label className="text-xs font-bold text-gray-400 block">Seu link de convite</label>
        <input
          type="text"
          readOnly
          value={nickname ? link : 'Carregando seu nickname...'}
          onFocus={(e) => e.target.select()}
          className="w-full bg-gray-900 border border-gray-700 px-3 py-2.5 rounded-lg text-xs text-white focus:outline-none focus:border-brand"
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={handleCompartilharWhatsApp}
            disabled={!nickname}
            className="bg-[#25d366] text-black font-bold px-3 py-3 rounded-xl text-xs hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            <IconeWhatsApp /> WhatsApp
          </button>
          <button
            onClick={handleCopiarLink}
            disabled={!nickname}
            className="bg-gray-900 border border-gray-700 text-white font-bold px-3 py-3 rounded-xl text-xs hover:border-brand disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            {copiado ? <Check className="icone text-brand" aria-hidden="true" /> : <Copy className="icone" aria-hidden="true" />}
            {copiado ? 'Copiado!' : 'Copiar link'}
          </button>
        </div>
      </div>

      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-brand text-sm flex items-center gap-2">
          <Coins className="icone text-yellow-400" aria-hidden="true" /> Recompensas
        </h3>

        {/* (a) Bônus próprio — quem foi indicado */}
        <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-800 space-y-2">
          <p className="text-xs font-bold text-white">Seu bônus de indicado</p>
          {!indicadoPor ? (
            <p className="text-[11px] text-gray-500">Você entrou sem link de convite.</p>
          ) : usuarioDados?.bonusConviteRecebido === true || bonusResgatado ? (
            <p className="text-[11px] text-brand font-bold">
              <Check className="icone" aria-hidden="true" /> Bônus resgatado — +{RECOMPENSA_CONVITE_MOEDAS} moedas!
            </p>
          ) : (usuarioDados?.checkinsTotal || 0) < CHECKINS_PARA_RECOMPENSA_CONVITE ? (
            <p className="text-[11px] text-gray-500">
              Faça check-in em 3 dias diferentes para liberar {RECOMPENSA_CONVITE_MOEDAS} moedas.
            </p>
          ) : temBonusProprio ? (
            <button
              onClick={handleResgatarBonus}
              disabled={resgatandoBonus}
              className="w-full bg-brand text-black font-bold px-3 py-2.5 rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
            >
              {resgatandoBonus ? 'Resgatando...' : `Resgatar ${RECOMPENSA_CONVITE_MOEDAS} moedas`}
            </button>
          ) : null}
        </div>

        {/* (b) Recompensas de indicações — quem indicou */}
        <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-800 space-y-2">
          <p className="text-xs font-bold text-white">Suas indicações</p>
          {convitesResgatados.size > 0 && (
            <p className="text-[11px] text-gray-500">
              Você já resgatou {convitesResgatados.size} de {LIMITE_INDICACOES_PREMIADAS} indicações premiadas.
            </p>
          )}
          {carregandoIndicacoes ? (
            <p className="text-[11px] text-gray-500 italic">Carregando...</p>
          ) : indicacoes.length === 0 ? (
            <p className="text-[11px] text-gray-500">
              Nenhum indicado completou 3 dias de treino ainda. Compartilhe seu link e ganhe {RECOMPENSA_CONVITE_MOEDAS} moedas
              por cada amigo que completar 3 dias de treino.
            </p>
          ) : indicacoesPendentes.length === 0 ? (
            <p className="text-[11px] text-brand font-bold">
              <Check className="icone" aria-hidden="true" /> Todas as recompensas de indicação já foram resgatadas!
            </p>
          ) : (
            <div className="space-y-2">
              {indicacoesPendentes.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-2 bg-gray-900 p-2.5 rounded-lg border border-gray-800"
                >
                  <p className="text-xs text-gray-300 min-w-0 flex-1">
                    <span className="font-bold text-white">@{n.dados.indicadoNickname || 'atleta'}</span> completou 3 dias de treino!
                  </p>
                  <button
                    onClick={() => handleResgatarIndicacao(n)}
                    disabled={resgatandoIndicacao === n.dados.indicadoUid}
                    className="shrink-0 bg-brand text-black font-bold px-3 py-2 rounded-lg text-[11px] hover:opacity-90 disabled:opacity-50"
                  >
                    {resgatandoIndicacao === n.dados.indicadoUid
                      ? 'Resgatando...'
                      : `Resgatar ${RECOMPENSA_CONVITE_MOEDAS} moedas`}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="text-[11px] text-gray-500 text-center">
          Saldo atual: <span className="text-white font-bold">{usuarioDados?.moedas || 0} moedas</span>
        </p>
      </div>
    </section>
  )
}
