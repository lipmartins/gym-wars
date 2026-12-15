import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { MISSAO_XP } from '../lib/constants'
import { missaoDoDia, concluirMissao, isMissaoConcluida } from '../utils/missoes'
import { Gift } from 'lucide-react'
import Icone from './Icone'

// Cartão da missão surpresa do dia: uma missão por dia valendo XP extra,
// separada das metas normais. O sorteio é determinístico (a mesma missão
// para todos os usuários no mesmo dia) e a conclusão é idempotente
// (uma única vez por dia, via transação em utils/missoes.js).
export default function MissaoDiaria() {
  const { usuarioDados, user } = useAuth()
  const toast = useToast()
  const [carregando, setCarregando] = useState(false)
  // Otimista: mostra concluída no toque; reverte se a escrita falhar
  // (a transação não tem compensação de latência e demorava a refletir).
  const [otimista, setOtimista] = useState(false)

  if (!usuarioDados) return null

  const missao = missaoDoDia()
  const concluida = isMissaoConcluida(usuarioDados) || otimista

  const handleConcluir = async () => {
    if (!user?.uid || concluida || carregando) return
    setCarregando(true)
    setOtimista(true)
    try {
      const res = await concluirMissao(user.uid, usuarioDados)
      if (res.sucesso) {
        toast.showToast(`Missão surpresa concluída! +${res.xpGanho} XP`, 'success')
      } else if (res.jaConcluida) {
        toast.showToast('Missão já concluída hoje!', 'info')
      } else if (!res.emAndamento) {
        setOtimista(false)
        toast.showToast(res.erro || 'Erro ao concluir a missão.', 'error')
      }
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="bg-cardBg p-4 rounded-xl border border-gray-800 relative overflow-hidden">
      <div className="absolute -right-6 -top-6 w-24 h-24 bg-brand/10 rounded-full blur-2xl" />
      <div className="flex justify-between items-center gap-3 relative">
        <div>
          <p className="text-xs font-bold text-brand uppercase tracking-wide flex items-center gap-1.5">
            <Gift className="icone" aria-hidden="true" /> Missão surpresa do dia
          </p>
          <p className="text-sm font-bold text-white flex items-center gap-2 mt-1.5">
            <Icone nome={missao.icone || 'star'} className="text-brand" /> {missao.nome}
          </p>
          <p className="text-xs text-gray-400 mt-1 leading-relaxed">{missao.descricao}</p>
          <p className="text-xs text-brand font-semibold mt-1.5">+{MISSAO_XP} XP</p>
        </div>
        <button
          onClick={handleConcluir}
          disabled={concluida || carregando}
          className={`font-bold px-3 py-1.5 rounded-lg text-xs transition-all shrink-0 cursor-pointer ${
            concluida
              ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
              : 'bg-brand text-black hover:opacity-90'
          }`}
        >
          {concluida ? '✓ Missão concluída!' : carregando ? 'Salvando...' : 'Concluir missão'}
        </button>
      </div>
    </div>
  )
}
