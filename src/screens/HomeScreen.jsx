import React, { useEffect, useState, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Avatar from '../components/Avatar'
import { calcularProgressoRPG, todayISO, todayDiaKey, METAS, DIAS_SEMANA_CHAVES, DIAS_SEMANA_NOMES } from '../lib/constants'
import { carregarRanking } from '../utils/firestoreHelpers'
import { uploadFotoUsuario } from '../utils/photoStorage'
import { doc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'

export default function HomeScreen({ onNavigate }) {
  const { usuarioDados, user } = useAuth()
  const toast = useToast()
  const [ranking, setRanking] = useState([])
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef(null)

  const hojeStr = todayISO() // Formato YYYY-MM-DD
  const [checkinFeitoHoje, setCheckinFeitoHoje] = useState(false)

  const rpg = calcularProgressoRPG(usuarioDados?.xp || 0)

  // 1. Sincronização e Trava Diária de Check-in
  useEffect(() => {
    if (usuarioDados?.dataUltimaAtividade === hojeStr || usuarioDados?.dataUltimoCheckin === hojeStr) {
      setCheckinFeitoHoje(true)
    } else {
      setCheckinFeitoHoje(false)
    }
  }, [usuarioDados?.dataUltimaAtividade, usuarioDados?.dataUltimoCheckin, hojeStr])

  // 2. Atualização do Ranking
  useEffect(() => {
    carregarRanking()
      ? carregarRanking().then(res => setRanking(Array.isArray(res) ? res : [])).catch(() => {})
      : setRanking([])
  }, [usuarioDados?.xpTemporada])

  // 3. Extração Inteligente do Treino do Dia
  const treinoHoje = () => {
    const hojeChave = todayDiaKey() // ex: 'segunda'
    const fonteTreino = usuarioDados?.treinoMensal || usuarioDados?.treinoAtual || usuarioDados?.treino || {}

    if (typeof fonteTreino !== 'object' || !fonteTreino) return []

    let lista = fonteTreino[hojeChave]
    if (!lista) {
      const chaveCurta = hojeChave.substring(0, 3) // 'seg'
      const chaveExtensa = Object.keys(fonteTreino).find(k => k.toLowerCase().startsWith(chaveCurta))
      if (chaveExtensa) lista = fonteTreino[chaveExtensa]
    }

    if (Array.isArray(lista)) {
      return lista.map(item => {
        if (typeof item === 'string') return item
        if (typeof item === 'object' && item !== null) {
          return `${item.nome || 'Exercício'} ${item.series ? `(${item.series}x${item.repeticoes || ''})` : ''}`
        }
        return String(item)
      })
    }

    return []
  }

  const handleCheckin = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !user?.uid) return

    if (checkinFeitoHoje || usuarioDados?.dataUltimoCheckin === hojeStr) {
      toast.showToast('Você já fez o check-in de hoje! Volte amanhã.', 'error')
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    setUploading(true)
    try {
      const url = await uploadFotoUsuario(user.uid, file, 'checkin')
      const mesAtualStr = hojeStr.substring(0, 7)
      const historicoDias = { ...(usuarioDados?.historicoDias || {}), [hojeStr]: 'treinou' }
      
      const xpGanho = 50
      const novoXpTotal = (usuarioDados?.xp || 0) + xpGanho
      const novoXpTemporada = (usuarioDados?.xpTemporada || 0) + xpGanho

      const userRef = doc(db, 'users', user.uid)
      await updateDoc(userRef, {
        xp: novoXpTotal,
        xpTemporada: novoXpTemporada,
        mesTemporada: usuarioDados?.mesTemporada || mesAtualStr,
        forca: (usuarioDados?.forca || 0) + 10,
        resistencia: (usuarioDados?.resistencia || 0) + 5,
        disciplina: (usuarioDados?.disciplina || 0) + 3,
        checkinsTotal: (usuarioDados?.checkinsTotal || 0) + 1,
        photoCheckinURL: url,
        historicoDias,
        dataUltimoCheckin: hojeStr,
        dataUltimaAtividade: hojeStr,
      })

      setCheckinFeitoHoje(true)
      toast.showToast('Check-in realizado! +50 XP', 'success')
    } catch (err) {
      console.error("Erro no check-in:", err)
      toast.showToast('Erro ao enviar foto: ' + (err.message || ''), 'error')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const rawMetas = usuarioDados?.metasConcluidasHoje
  const metasConcluidas = Array.isArray(rawMetas) ? rawMetas : []
  const listaMetas = Array.isArray(METAS) ? METAS : []
  const exerciciosHoje = treinoHoje()

  return (
    <section className="space-y-5 fade-in">
      {/* Card principal do usuário */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3 relative overflow-hidden">
        <div className="flex items-center gap-3">
          <Avatar photoURL={usuarioDados?.photoURL} nome={usuarioDados?.nome} size="md" />
          <div className="flex-1">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="font-bold text-base text-white">{usuarioDados?.nome || 'Atleta'}</h2>
                <span className="text-xs font-semibold text-brand">{rpg.titulo}</span>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-orange-400 block">
                  <i className="fa-solid fa-fire"></i> {usuarioDados?.streak || 0} dias
                </span>
                <span className="text-[10px] text-gray-500">Sequência Atual</span>
              </div>
            </div>

            <div className="mt-2">
              <div className="flex justify-between text-[10px] text-gray-400 mb-1">
                <span>Nível {rpg.nivel}</span>
                <span>{rpg.xpAtualNivel || 0}/100 XP</span>
              </div>
              <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden">
                <div className="bg-brand h-full transition-all duration-500" style={{ width: `${Math.min(100, rpg.xpAtualNivel || 0)}%` }}></div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-800/80 text-center text-xs">
          <div className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
            <span className="text-red-400 font-bold block">
              <i className="fa-solid fa-dumbbell"></i> {usuarioDados?.forca || 0}
            </span>
            <span className="text-[9px] text-gray-500 uppercase">Força</span>
          </div>
          <div className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
            <span className="text-blue-400 font-bold block">
              <i className="fa-solid fa-heart-pulse"></i> {usuarioDados?.resistencia || 0}
            </span>
            <span className="text-[9px] text-gray-500 uppercase">Resistência</span>
          </div>
          <div className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
            <span className="text-purple-400 font-bold block">
              <i className="fa-solid fa-brain"></i> {usuarioDados?.disciplina || 0}
            </span>
            <span className="text-[9px] text-gray-500 uppercase">Disciplina</span>
          </div>
        </div>
      </div>

      {/* Check-in Diário */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-brand uppercase tracking-wider">Check-in de Treino</span>
          <span className="text-xs text-gray-400 capitalize">{DIAS_SEMANA_NOMES[todayDiaKey()]}</span>
        </div>
        <input type="file" ref={fileInputRef} accept="image/*" capture="environment" className="hidden" onChange={handleCheckin} />
        
        {checkinFeitoHoje ? (
          <button
            disabled
            className="w-full bg-gray-800/50 border border-gray-700 text-gray-400 font-bold p-3 rounded-lg text-sm flex items-center justify-center gap-2 cursor-not-allowed"
          >
            <i className="fa-solid fa-lock text-brand"></i> Check-in de Hoje Concluído! (Liberado Amanhã)
          </button>
        ) : (
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="w-full bg-brand/10 border border-brand text-brand font-bold p-3 rounded-lg text-sm flex items-center justify-center gap-2 hover:bg-brand hover:text-black transition-all disabled:opacity-50 cursor-pointer"
          >
            {uploading ? (
              <><i className="fa-solid fa-spinner fa-spin"></i> Enviando...</>
            ) : (
              <><i className="fa-solid fa-camera"></i> Foto na Academia (+50 XP | +10 Força | +5 Res | +3 Disc)</>
            )}
          </button>
        )}
      </div>

      {/* Resumo Treino + Metas */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-left">
          <p className="text-xs text-gray-400 font-bold mb-1">
            <i className="fa-solid fa-bullseye text-brand"></i> Objetivo:
          </p>
          <p className="text-xs text-brand font-semibold mb-2">{usuarioDados?.objetivo || 'Saúde'}</p>
          <p className="text-xs text-gray-400 font-bold mb-1">
            <i className="fa-solid fa-dumbbell text-brand"></i> Treino Hoje:
          </p>
          <div className="text-xs text-gray-300 leading-relaxed max-h-20 overflow-y-auto">
            {exerciciosHoje.length === 0 ? (
              'Nenhum treino definido.'
            ) : (
              exerciciosHoje.map((ex, i) => <div key={i}>• {ex}</div>)
            )}
          </div>
        </div>
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
          <p className="text-xs text-gray-400 font-bold">
            <i className="fa-solid fa-list-check text-brand"></i> Metas do Dia:
          </p>
          <div className="space-y-1 text-[11px] text-gray-300">
            {listaMetas.length === 0 ? (
              <span className="text-gray-500">Sem metas cadastradas.</span>
            ) : (
              listaMetas.map((m) => (
                <div key={m.id || m.nome} className="flex items-center gap-1.5">
                  <i className={`fa-solid ${metasConcluidas.includes(m.id) ? 'fa-check text-brand' : 'fa-xmark text-red-500'}`}></i>
                  <span className={metasConcluidas.includes(m.id) ? 'line-through text-gray-500' : ''}>{m.nome}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Ranking */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-brand text-sm flex items-center gap-2">
          <i className="fa-solid fa-trophy"></i> Ranking da Temporada
        </h3>
        <div className="space-y-1 text-xs">
          {ranking.length === 0 ? (
            <p className="text-gray-500">Carregando...</p>
          ) : (
            ranking.slice(0, 5).map((d, i) => {
              const isMe = d.id === user?.uid
              return (
                <div
                  key={d.id || i}
                  className={`flex justify-between items-center p-2 rounded border ${
                    isMe ? 'bg-brand/10 border-brand/50' : 'bg-gray-900/40 border-gray-800'
                  }`}
                >
                  <span className="font-bold text-gray-300">
                    #{i + 1} {d.nome} <span className="text-[10px] text-gray-500">(@{d.nickname})</span>
                    {isMe && <span className="text-brand ml-1">(Você)</span>}
                  </span>
                  <span className="text-brand font-bold">{d.xpTemporada || 0} XP</span>
                </div>
              )
            })
          )}
        </div>
      </div>
    </section>
  )
}
