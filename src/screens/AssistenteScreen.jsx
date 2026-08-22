import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { gerarTreinoEDietaComIA } from '../utils/geminiService'

export default function AssistenteScreen({ onNavigate }) {
  const { usuarioDados, atualizarUsuario } = useAuth()
  const toast = useToast()
  const [carregando, setCarregando] = useState(false)

  const handleGerarPlano = async () => {
    setCarregando(true)
    try {
      const planoGerado = await gerarTreinoEDietaComIA(usuarioDados)

      await atualizarUsuario({
        treinoMensal: planoGerado.treinoMensal,
        planoAlimentar: planoGerado.planoAlimentar,
      })

      toast('Treino e Dieta atualizados com sucesso pela IA!')
      if (onNavigate) onNavigate('treino')
    } catch (err) {
      toast('Erro ao gerar plano: ' + err.message, 'error')
    } finally {
      setCarregando(false)
    }
  }

  return (
    <section className="space-y-5">
      <div className="bg-cardBg p-5 rounded-xl border border-gray-800 space-y-4 text-center">
        <div className="w-16 h-16 bg-brand/10 border border-brand rounded-full flex items-center justify-center mx-auto text-brand text-2xl">
          <i className="fa-solid fa-wand-magic-sparkles"></i>
        </div>

        <div>
          <h2 className="text-lg font-bold text-white">Assistente Mestre da IA</h2>
          <p className="text-xs text-gray-400 mt-1">
            Analisando seu perfil de RPG (Objetivo: <span className="text-brand font-semibold">{usuarioDados?.objetivo || 'Saúde'}</span>), a IA irá calcular o melhor plano de treino e plano alimentar para acelerar seus pontos.
          </p>
        </div>

        <button
          onClick={handleGerarPlano}
          disabled={carregando}
          className="w-full bg-brand text-black font-bold p-3 rounded-lg text-sm flex items-center justify-center gap-2 hover:bg-brand/90 transition-all disabled:opacity-50 cursor-pointer"
        >
          {carregando ? (
            <><i className="fa-solid fa-spinner fa-spin"></i> Forjando Treino & Dieta...</>
          ) : (
            <><i className="fa-solid fa-robot"></i> Gerar Novo Plano Automaticamente</>
          )}
        </button>
      </div>

      {usuarioDados?.planoAlimentar && (
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
          <h3 className="text-xs font-bold text-brand uppercase tracking-wider flex items-center gap-2">
            <i className="fa-solid fa-utensils"></i> Dica do Mestre da IA
          </h3>
          <p className="text-xs text-gray-300 italic bg-gray-900/60 p-3 rounded-lg border border-gray-800">
            "{usuarioDados.planoAlimentar.dicaEspecial}"
          </p>
        </div>
      )}
    </section>
  )
}
