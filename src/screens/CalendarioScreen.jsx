import React from 'react'
import { useAuth } from '../context/AuthContext'
import { NOMES_MESES } from '../constants'
import { dataLocalKeyFromYMD } from '../utils/rpg'

export default function CalendarioScreen() {
  const { usuarioDados } = useAuth()
  if (!usuarioDados) return null

  const hoje = new Date()
  const ano = hoje.getFullYear()
  const mes = hoje.getMonth()
  const totalDias = new Date(ano, mes + 1, 0).getDate()
  const diaHoje = hoje.getDate()
  const hist = usuarioDados.historicoDias || {}

  const dias = []
  for (let d = 1; d <= totalDias; d++) {
    const dataKey = dataLocalKeyFromYMD(ano, mes + 1, d)
    const status = hist[dataKey]
    let bgClass = 'bg-gray-900 border-gray-800 text-gray-500'
    if (status === 'treinou') bgClass = 'bg-emerald-500/20 border-emerald-500 text-emerald-400 font-bold'
    else if (status === 'metas') bgClass = 'bg-blue-500/20 border-blue-500 text-blue-400 font-bold'
    else if (d < diaHoje && !status) bgClass = 'bg-red-500/20 border-red-500/40 text-red-400'

    dias.push(
      <div key={d} className={`p-2 rounded-lg border ${bgClass} ${d === diaHoje ? 'ring-1 ring-brand' : ''}`}>
        {d}
      </div>
    )
  }

  return (
    <section className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-brand">Agenda Fitness</h2>
        <span className="text-sm font-bold text-gray-300 capitalize bg-gray-800 px-3 py-1 rounded-lg border border-gray-700">
          {NOMES_MESES[mes]} / {ano}
        </span>
      </div>

      <div className="flex gap-4 text-xs justify-center bg-cardBg p-3 rounded-xl border border-gray-800 flex-wrap">
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span> Treinou
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded-full bg-blue-500 inline-block"></span> Metas
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span> Faltou
        </span>
      </div>

      <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
        <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold text-gray-400 mb-2">
          <div>Dom</div>
          <div>Seg</div>
          <div>Ter</div>
          <div>Qua</div>
          <div>Qui</div>
          <div>Sex</div>
          <div>Sáb</div>
        </div>
        <div className="grid grid-cols-7 gap-2 text-center text-xs">{dias}</div>
      </div>
    </section>
  )
}
