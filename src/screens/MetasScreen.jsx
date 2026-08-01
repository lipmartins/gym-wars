import React, { useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { METAS_DIARIAS } from '../constants'
import { dataLocalKey } from '../utils/rpg'

export default function MetasScreen() {
  const { usuarioDados, atualizarUsuario } = useAuth()
  const toast = useToast()

  const hojeStr = dataLocalKey()
  const verificadoRef = useRef(false)

  // Verifica se mudou o dia apenas uma vez ao montar ou quando a data local mudar
  useEffect(() => {
    if (!usuarioDados || verificadoRef.current) return

    // Se a última data gravada for diferente de hoje, limpa as metas concluídas para o novo dia
    if (usuarioDados.dataUltimaAtividade && usuarioDados.dataUltimaAtividade !== hojeStr) {
      atualizarUsuario({
        metasConcluidasHoje: [],
        dataUltimaAtividade: hojeStr
      })
      verificadoRef.current = true
    } else if (!usuarioDados.dataUltimaAtividade) {
      // Primeira inicialização caso não tenha o campo salvo
      atualizarUsuario({
        metasConcluidasHoje: [],
        dataUltimaAtividade: hojeStr
      })
      verificadoRef.current = true
    }
  }, [hojeStr])

  if (!usuarioDados) return null
  const concluidas = usuarioDados.metasConcluidasHoje || []

  const cumprirMeta = async (meta) => {
    if (concluidas.includes(meta.id)) return toast('Meta já concluída hoje!', 'info')

    const novasConcluidas = [...concluidas, meta.id]
    const updates = {
      metasConcluidasHoje: novasConcluidas,
      xp: (usuarioDados.xp || 0) + meta.xp,
    }
    if (meta.atributos.disciplina) updates.disciplina = (usuarioDados.disciplina || 0) + meta.atributos.disciplina
    if (meta.atributos.resistencia) updates.resistencia = (usuarioDados.resistencia || 0) + meta.atributos.resistencia
    if (meta.atributos.forca) updates.forca = (usuarioDados.forca || 0) + meta.atributos.forca

    const historicoDias = { ...(usuarioDados.historicoDias || {}), [hojeStr]: 'metas' }

    await atualizarUsuario({ ...updates, historicoDias, dataUltimaAtividade: hojeStr })
    toast(`Meta concluída! +${meta.xp} XP`)
  }

  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold text-brand">Metas Diárias</h2>
      <p className="text-xs text-gray-400">Complete suas missões diárias para ganhar XP e Atributos!</p>

      <div className="space-y-3">
        {METAS_DIARIAS.map((meta) => {
          const feito = concluidas.includes(meta.id)
          return (
            <div key={meta.id} className="bg-cardBg p-4 rounded-xl border border-gray-800 flex justify-between items-center">
              <div>
                <p className="text-sm font-bold text-white flex items-center gap-2">
                  <i className={`fa-solid ${meta.icon} ${meta.iconColor}`}></i> {meta.nome}
                </p>
                <p className="text-xs text-brand font-semibold">
                  +{meta.xp} XP
                  {meta.atributos.forca ? ` | +${meta.atributos.forca} Força` : ''}
                  {meta.atributos.resistencia ? ` | +${meta.atributos.resistencia} Resistência` : ''}
                  {meta.atributos.disciplina ? ` | +${meta.atributos.disciplina} Disciplina` : ''}
                </p>
              </div>
              <button
                onClick={() => cumprirMeta(meta)}
                disabled={feito}
                className={`font-bold px-3 py-1.5 rounded-lg text-xs transition-all ${
                  feito ? 'bg-gray-800 text-gray-500 cursor-not-allowed' : 'bg-brand text-black hover:opacity-90'
                }`}
              >
                {feito ? '✓ Feito' : 'Concluir'}
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
