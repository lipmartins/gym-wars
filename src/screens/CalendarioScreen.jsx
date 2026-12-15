import React from 'react'
import { useAuth } from '../context/AuthContext'
import { NOMES_MESES } from '../lib/constants'

// Função auxiliar para formatar YYYY-MM-DD
function formatarDataKey(ano, mes, dia) {
  const m = String(mes).padStart(2, '0')
  const d = String(dia).padStart(2, '0')
  return `${ano}-${m}-${d}`
}

export default function CalendarioScreen() {
  const { usuarioDados } = useAuth()
  if (!usuarioDados) {
    return (
      <section className="space-y-4 fade-in">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
          <p className="text-sm text-gray-400 text-center py-8 animate-pulse">A carregar o calendário...</p>
        </div>
      </section>
    )
  }

  const hoje = new Date()
  const ano = hoje.getFullYear()
  const mes = hoje.getMonth()
  const totalDias = new Date(ano, mes + 1, 0).getDate()
  const primeiroDiaSemana = new Date(ano, mes, 1).getDay() // 0 = Domingo, 1 = Segunda, ...
  const diaHoje = hoje.getDate()
  const hist = { ...(usuarioDados.historicoDias || {}) }
  // Hoje também é derivado do estado atual: metas concluídas hoje e
  // check-in de hoje marcam o dia mesmo se o historicoDias ainda não
  // tiver a entrada (contas antigas, conclusão por outro caminho).
  const hojeKey = formatarDataKey(ano, mes + 1, diaHoje)
  const metasHoje =
    usuarioDados.dataUltimaAtividade === hojeKey &&
    Array.isArray(usuarioDados.metasConcluidasHoje) &&
    usuarioDados.metasConcluidasHoje.length > 0
  const treinouHoje = usuarioDados.dataUltimoCheckin === hojeKey
  if (metasHoje || treinouHoje) {
    const atual = hist[hojeKey]
    hist[hojeKey] =
      atual === 'treinou_e_metas' || (metasHoje && treinouHoje)
        ? 'treinou_e_metas'
        : atual === 'treinou' && metasHoje
          ? 'treinou_e_metas'
          : atual === 'metas' && treinouHoje
            ? 'treinou_e_metas'
            : atual || (treinouHoje ? 'treinou' : 'metas')
  }
  // Dia em que a conta foi criada (YYYY-MM-DD): dias anteriores não
  // são "Faltou" — a pessoa nem tinha conta ainda.
  const criadoEmKey = usuarioDados.criadoEm
    ? String(usuarioDados.criadoEm).slice(0, 10)
    : null

  const dias = []

  // Preenche os espaços vazios antes do dia 1 para alinhar os dias da semana corretamente
  for (let i = 0; i < primeiroDiaSemana; i++) {
    dias.push(
      <div key={`vazio-${i}`} className="p-2 border border-transparent"></div>
    )
  }

  // Preenche os dias do mês
  for (let d = 1; d <= totalDias; d++) {
    const dataKey = formatarDataKey(ano, mes + 1, d)
    const status = hist[dataKey]
    let bgClass = 'bg-gray-900 border-gray-800 text-gray-500'

    if (status === 'treinou_e_metas') {
      bgClass = 'bg-emerald-500/20 border-emerald-500 text-emerald-400 font-bold ring-1 ring-blue-400'
    } else if (status === 'treinou') {
      bgClass = 'bg-emerald-500/20 border-emerald-500 text-emerald-400 font-bold'
    } else if (status === 'metas') {
      bgClass = 'bg-blue-500/20 border-blue-500 text-blue-400 font-bold'
    } else if (d < diaHoje && !status && (!criadoEmKey || dataKey >= criadoEmKey)) {
      bgClass = 'bg-red-500/20 border-red-500/40 text-red-400'
    } else if (criadoEmKey && dataKey < criadoEmKey && !status) {
      // Antes da criação da conta: neutro/apagado, nunca "Faltou".
      bgClass = 'bg-gray-900/40 border-gray-800/60 text-gray-600'
    }

    dias.push(
      <div 
        key={d} 
        className={`p-2 rounded-lg border text-center font-medium ${bgClass} ${d === diaHoje ? 'ring-2 ring-brand' : ''}`}
      >
        {d}
      </div>
    )
  }

  return (
    <section className="space-y-4 fade-in">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-brand">Agenda Fitness</h2>
        <span className="text-sm font-bold text-gray-300 capitalize bg-gray-800 px-3 py-1 rounded-lg border border-gray-700">
          {NOMES_MESES[mes]} / {ano}
        </span>
      </div>

      <div className="flex gap-4 text-xs justify-center bg-cardBg p-3 rounded-xl border border-gray-800 flex-wrap">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span> Treinou
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-blue-500 inline-block"></span> Metas
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span> Faltou
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block ring-2 ring-blue-400"></span> Treinou + Metas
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
        <div className="grid grid-cols-7 gap-2 text-xs">{dias}</div>
      </div>
    </section>
  )
}
