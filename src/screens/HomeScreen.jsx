import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import Avatar from '../components/Avatar'
import { calcularProgressoRPG, nomeDiaHoje } from '../utils/rpg'
import { METAS_DIARIAS, DIAS_SEMANA_CURTO } from '../constants'
import { carregarRanking } from '../utils/firestoreHelpers'

export default function HomeScreen() {
  const { usuarioDados, atualizarUsuario } = useAuth()
  const [ranking, setRanking] = useState([])
  const [loadingRanking, setLoadingRanking] = useState(true)

  const hoje = new Date()
  const mesAtualKey = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`
  const hojeKey = `${mesAtualKey}-${String(hoje.getDate()).padStart(2, '0')}`

  useEffect(() => {
    async function buscarRanking() {
      try {
        setLoadingRanking(true)
        const listaUsuarios = await carregarRanking()
        
        // Garante array válido e calcula XP mensal
        const listaFormatada = (Array.isArray(listaUsuarios) ? listaUsuarios : []).map(u => {
          const xpMensal = u.historicoXpMensal?.[mesAtualKey] || u.xp || 0
          return {
            ...u,
            xpMensal
          }
        })

        // Ordena do maior XP mensal para o menor
        listaFormatada.sort((a, b) => b.xpMensal - a.xpMensal)
        setRanking(listaFormatada)
      } catch (err) {
        console.error("Erro ao carregar ranking:", err)
      } finally {
        setLoadingRanking(false)
      }
    }

    buscarRanking()
  }, [mesAtualKey])

  if (!usuarioDados) return null

  const rpg = calcularProgressoRPG(usuarioDados.xp || 0)
  const diaChave = nomeDiaHoje()

  // Tratamento de segurança contra erros de objeto no .map
  const rawTreinoHoje = usuarioDados.treinoMensal?.[diaChave]
  const exerciciosHoje = Array.isArray(rawTreinoHoje) ? rawTreinoHoje : []

  const aguaHoje = usuarioDados.registrosAgua?.[hojeKey] || 0

  const registrarAgua = async (quantidade) => {
    const registrosAgua = usuarioDados.registrosAgua || {}
    const atual = registrosAgua[hojeKey] || 0
    const novoValor = atual + quantidade

    // Atualiza o XP total e o XP mensal do mês vigente
    const xpAtual = usuarioDados.xp || 0
    const historicoXp = usuarioDados.historicoXpMensal || {}
    const xpMensalAtual = historicoXp[mesAtualKey] || xpAtual

    await atualizarUsuario({
      registrosAgua: {
        ...registrosAgua,
        [hojeKey]: novoValor
      },
      xp: xpAtual + 10,
      historicoXpMensal: {
        ...historicoXp,
        [mesAtualKey]: xpMensalAtual + 10
      }
    })
  }

  const top3 = ranking.slice(0, 3)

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

      {/* Top 3 do Mês */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-sm text-yellow-400 flex items-center gap-2">
            <i className="fa-solid fa-trophy"></i> Top 3 do Mês
          </h3>
          <span className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">Reseta Mensalmente</span>
        </div>

        {loadingRanking ? (
          <p className="text-xs text-gray-500 animate-pulse">Carregando pódio...</p>
        ) : (
          <div className="grid grid-cols-3 gap-2 pt-2">
            {/* 2º Lugar */}
            <div className="flex flex-col items-center bg-gray-900/60 p-2.5 rounded-xl border border-gray-800/80">
              <span className="text-lg">🥈</span>
              <span className="text-xs font-bold text-gray-200 truncate w-full text-center mt-1">
                {top3[1]?.nome || '---'}
              </span>
              <span className="text-[10px] text-brand font-semibold">{top3[1] ? `${top3[1].xpMensal} XP` : '0 XP'}</span>
            </div>

            {/* 1º Lugar */}
            <div className="flex flex-col items-center bg-brand/10 p-2.5 rounded-xl border border-brand/30 -translate-y-1 shadow-lg shadow-brand/5">
              <span className="text-xl">🥇</span>
              <span className="text-xs font-bold text-brand truncate w-full text-center mt-1">
                {top3[0]?.nome || '---'}
              </span>
              <span className="text-[10px] text-brand font-bold">{top3[0] ? `${top3[0].xpMensal} XP` : '0 XP'}</span>
            </div>

            {/* 3º Lugar */}
            <div className="flex flex-col items-center bg-gray-900/60 p-2.5 rounded-xl border border-gray-800/80">
              <span className="text-lg">🥉</span>
              <span className="text-xs font-bold text-gray-200 truncate w-full text-center mt-1">
                {top3[2]?.nome || '---'}
              </span>
              <span className="text-[10px] text-brand font-semibold">{top3[2] ? `${top3[2].xpMensal} XP` : '0 XP'}</span>
            </div>
          </div>
        )}
      </div>

      {/* Ranking Mensal Geral */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-sm text-brand flex items-center gap-2">
          <i className="fa-solid fa-ranking-star"></i> Ranking Mensal de Amigos
        </h3>

        <div className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
          {ranking.length === 0 ? (
            <p className="text-gray-500 italic py-2">Nenhum jogador registrado no ranking ainda.</p>
          ) : (
            ranking.map((user, idx) => {
              const eEU = user.uid === usuarioDados.uid
              return (
                <div
                  key={user.uid || idx}
                  className={`flex justify-between items-center p-2.5 rounded-lg border transition-all ${
                    eEU
                      ? 'bg-brand/10 border-brand/40 font-bold text-white'
                      : 'bg-gray-900/60 border-gray-800 text-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`w-5 text-center text-xs font-extrabold ${idx < 3 ? 'text-brand' : 'text-gray-500'}`}>
                      #{idx + 1}
                    </span>
                    <span className="truncate max-w-[130px]">{user.nome || 'Atleta'} {eEU && '(Você)'}</span>
                  </div>
                  <span className="text-brand text-xs font-semibold">{user.xpMensal} XP</span>
                </div>
              )
            })
          )}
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
