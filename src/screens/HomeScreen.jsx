import React from 'react'
import { useAuth } from '../context/AuthContext'
import Avatar from '../components/Avatar'
import { calcularProgressoRPG, dataLocalKeyFromDate, nomeDiaHoje } from '../utils/rpg'
import { METAS_DIARIAS, DIAS_SEMANA_CURTO } from '../constants'

export default function HomeScreen() {
  const { usuarioDados, atualizarUsuario } = useAuth()

  if (!usuarioDados) return null

  const rpg = calcularProgressoRPG(usuarioDados.xp || 0)
  const diaChave = nomeDiaHoje()

  // Tratamento de segurança para não quebrar com .map
  const rawTreinoHoje = usuarioDados.treinoMensal?.[diaChave]
  const exerciciosHoje = Array.isArray(rawTreinoHoje) ? rawTreinoHoje : []

  const conquistas = Array.isArray(usuarioDados.conquistas) ? usuarioDados.conquistas : []

  const registrarAgua = async (quantidade) => {
    const hojeKey = dataLocalKeyFromDate(new Date())
    const registrosAgua = usuarioDados.registrosAgua || {}
    const atual = registrosAgua[hojeKey] || 0
    const novoValor = atual + quantidade

    await atualizarUsuario({
      registrosAgua: {
        ...registrosAgua,
        [hojeKey]: novoValor
      },
      xp: (usuarioDados.xp || 0) + 10
    })
  }

  const hojeKey = dataLocalKeyFromDate(new Date())
  const aguaHoje = usuarioDados.registrosAgua?.[hojeKey] || 0

  return (
    <section className="space-y-4">
      {/* Header Perfil */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 flex items-center gap-4">
        <Avatar />
        <div className="flex-1">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-bold text-white">{usuarioDados.nome || 'Guerreiro'}</h2>
            <span className="text-xs bg-brand/10 text-brand px-2 py-0.5 rounded font-bold border border-brand/20">
              Nível {rpg.nivel}
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-0.5">{rpg.titulo}</p>

          {/* Barra de XP */}
          <div className="mt-2 space-y-1">
            <div className="flex justify-between text-[10px] text-gray-400">
              <span>XP: {rpg.xpNoNivel} / {rpg.xpParaProximo}</span>
              <span>{Math.round(rpg.porcentagem)}%</span>
            </div>
            <div className="w-full bg-gray-900 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-brand h-full transition-all duration-500"
                style={{ width: `${rpg.porcentagem}%` }}
              ></div>
            </div>
          </div>
        </div>
      </div>

      {/* Treino do Dia */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-sm text-brand flex items-center gap-2">
            <i className="fa-solid fa-dumbbell"></i> Treino de Hoje ({DIAS_SEMANA_CURTO[diaChave] || 'Hoje'})
          </h3>
          <span className="text-xs text-gray-400">{exerciciosHoje.length} exercícios</span>
        </div>

        <div className="space-y-1 text-xs">
          {exerciciosHoje.length === 0 ? (
            <p className="text-gray-500 italic py-2">Nenhum exercício agendado para hoje.</p>
          ) : (
            exerciciosHoje.map((ex, idx) => (
              <div key={idx} className="bg-gray-900/80 p-2.5 rounded-lg border border-gray-800 text-gray-200 flex items-center gap-2">
                <i className="fa-solid fa-circle-check text-brand text-xs"></i>
                <span>{ex}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Meta de Água */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-sm text-blue-400 flex items-center gap-2">
            <i className="fa-solid fa-droplet"></i> Hidratação Diária
          </h3>
          <span className="text-xs text-gray-400">{aguaHoje} / {METAS_DIARIAS.agua} ml</span>
        </div>

        <div className="w-full bg-gray-900 rounded-full h-2 overflow-hidden">
          <div
            className="bg-blue-500 h-full transition-all duration-300"
            style={{ width: `${Math.min(100, (aguaHoje / METAS_DIARIAS.agua) * 100)}%` }}
          ></div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => registrarAgua(250)}
            className="flex-1 bg-gray-900 hover:bg-gray-800 border border-gray-800 py-2 rounded-lg text-xs text-gray-200 font-medium transition-all"
          >
            +250ml
          </button>
          <button
            onClick={() => registrarAgua(500)}
            className="flex-1 bg-gray-900 hover:bg-gray-800 border border-gray-800 py-2 rounded-lg text-xs text-gray-200 font-medium transition-all"
          >
            +500ml
          </button>
        </div>
      </div>
    </section>
  )
}
