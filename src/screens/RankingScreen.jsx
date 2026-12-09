import React, { useEffect, useState } from 'react'
import { collection, query, orderBy, limit, getDocs } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../context/AuthContext'
import { calcularProgressoRPG } from '../lib/constants'
import Avatar from '../components/Avatar'

// Ranking de usuários por XP — mesma lógica de ordenação que o
// carregarRanking() de utils/firestoreHelpers.js (orderBy xp desc),
// lendo a coleção 'users', que é onde o AuthContext grava os perfis.
export default function RankingScreen({ onNavigate }) {
  const { user } = useAuth()
  const [ranking, setRanking] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    let cancelado = false

    async function carregar() {
      setCarregando(true)
      setErro(null)
      try {
        const q = query(
          collection(db, 'users'),
          orderBy('xp', 'desc'),
          limit(50)
        )
        const querySnapshot = await getDocs(q)
        if (cancelado) return
        setRanking(
          querySnapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          }))
        )
      } catch (err) {
        console.error('Erro ao carregar ranking:', err)
        if (!cancelado) setErro('Não foi possível carregar o ranking. Tente novamente.')
      } finally {
        if (!cancelado) setCarregando(false)
      }
    }

    carregar()
    return () => {
      cancelado = true
    }
  }, [tentativa])

  return (
    <section className="space-y-5 fade-in">
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-1">
        <h2 className="font-bold text-base text-white flex items-center gap-2">
          <i className="fa-solid fa-trophy text-brand"></i> Ranking da Temporada
        </h2>
        <p className="text-xs text-gray-400">
          Os guerreiros com mais XP no Gym Wars. Complete treinos e check-ins para subir de nível.
        </p>
      </div>

      {carregando ? (
        <p className="text-gray-500 text-sm text-center py-8 animate-pulse">A carregar ranking...</p>
      ) : erro ? (
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-center space-y-2">
          <p className="text-red-400 text-sm font-bold">{erro}</p>
          <button
            onClick={() => setTentativa((t) => t + 1)}
            className="text-xs text-brand font-bold underline"
          >
            Tentar novamente
          </button>
        </div>
      ) : ranking.length === 0 ? (
        <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-2">
          <i className="fa-solid fa-trophy text-3xl text-gray-600"></i>
          <p className="text-sm text-gray-400 font-bold">Ainda não há guerreiros no ranking.</p>
          <p className="text-xs text-gray-500">Seja o primeiro a ganhar XP com um check-in de treino!</p>
        </div>
      ) : (
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-1">
          {ranking.map((d, i) => {
            const isMe = d.id === user?.uid
            const rpg = calcularProgressoRPG(d.xp || 0)
            const posicao = i + 1
            const medalha =
              posicao === 1 ? 'text-yellow-400' : posicao === 2 ? 'text-gray-300' : posicao === 3 ? 'text-orange-400' : 'text-gray-500'
            return (
              <div
                key={d.id || i}
                className={`flex items-center gap-3 p-2 rounded-lg border ${
                  isMe ? 'bg-brand/10 border-brand/50' : 'bg-gray-900/40 border-gray-800'
                }`}
              >
                <span className={`w-7 text-center font-bold text-sm ${medalha}`}>
                  {posicao <= 3 ? <i className="fa-solid fa-medal"></i> : `#${posicao}`}
                </span>
                <Avatar photoURL={d.photoURL} nome={d.nome} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    {d.nome || 'Atleta'}{' '}
                    <span className="text-[10px] text-gray-500 font-normal">(@{d.nickname || 'atleta'})</span>
                    {isMe && <span className="text-brand ml-1 text-xs">(Você)</span>}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    Nível {rpg.nivel} <span className={rpg.titleColor}>• {rpg.titulo}</span>
                  </p>
                </div>
                <span className="text-brand font-bold text-sm whitespace-nowrap">
                  {d.xp || 0} XP
                </span>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
