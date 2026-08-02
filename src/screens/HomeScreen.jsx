import React, { useEffect, useState, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Avatar from '../components/Avatar'
import { calcularProgressoRPG, dataLocalKey, nomeDiaHoje } from '../utils/rpg'
import { METAS_DIARIAS, DIAS_SEMANA_CURTO } from '../constants'
import { carregarRanking } from '../utils/firestoreHelpers'
import { uploadFotoUsuario } from '../utils/photoStorage'

export default function HomeScreen({ onNavigate }) {
  const { usuarioDados, firebaseUser, atualizarUsuario } = useAuth()
  const toast = useToast()
  const [ranking, setRanking] = useState([])
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef(null)

  const rpg = calcularProgressoRPG(usuarioDados?.xp || 0)
  const hojeStr = dataLocalKey()
  const mesAtualStr = hojeStr.substring(0, 7)

  // 1. Verificação unificada de virada de dia e mês
  useEffect(() => {
    async function verificarViradaDia() {
      if (!usuarioDados || !firebaseUser?.uid) return

      let updates = {}
      let precisaAtualizar = false

      // Reset Diário de Metas usando a mesma chave sincronizada (dataUltimaAtividade)
      if (usuarioDados.dataUltimaAtividade && usuarioDados.dataUltimaAtividade !== hojeStr) {
        updates.metasConcluidasHoje = []
        updates.dataUltimaAtividade = hojeStr
        precisaAtualizar = true
      } else if (!usuarioDados.dataUltimaAtividade) {
        updates.metasConcluidasHoje = []
        updates.dataUltimaAtividade = hojeStr
        precisaAtualizar = true
      }

      // Reset Mensal do Ranking da Temporada
      if (usuarioDados.mesTemporada !== mesAtualStr) {
        updates.xpTemporada = 0
        updates.mesTemporada = mesAtualStr
        precisaAtualizar = true
      }

      if (precisaAtualizar) {
        try {
          await atualizarUsuario(updates)
        } catch (err) {
          console.error("Erro ao sincronizar virada de dia:", err)
        }
      }
    }

    verificarViradaDia()
  }, [hojeStr, mesAtualStr, usuarioDados, firebaseUser?.uid])

  // Atualiza o ranking observando o xpTemporada
  useEffect(() => {
    carregarRanking().then(setRanking).catch(() => {})
  }, [usuarioDados?.xpTemporada])

  const treinoHoje = () => {
    const hojeChave = DIAS_SEMANA_CURTO[new Date().getDay()]
    return (usuarioDados?.treinoMensal || {})[hojeChave] || []
  }

  const handleCheckin = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(true)

    try {
      // Compressão via Canvas para evitar travamentos de memória com fotos grandes de câmera
      const compressedBlob = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = (event) => {
          const img = new Image()
          img.onload = () => {
            const canvas = document.createElement('canvas')
            const MAX_SIZE = 800
            let width = img.width
            let height = img.height

            if (width > height) {
              if (width > MAX_SIZE) {
                height *= MAX_SIZE / width
                width = MAX_SIZE
              }
            } else {
              if (height > MAX_SIZE) {
                width *= MAX_SIZE / height
                height = MAX_SIZE
              }
            }

            canvas.width = width
            canvas.height = height
            const ctx = canvas.getContext('2d')
            ctx.drawImage(img, 0, 0, width, height)

            canvas.toBlob(
              (blob) => {
                if (blob) resolve(blob)
                else reject(new Error('Falha ao compactar imagem.'))
              },
              'image/jpeg',
              0.8
            )
          }
          img.onerror = () => reject(new Error('Erro ao carregar arquivo de imagem.'))
          img.src = event.target.result
        }
        reader.onerror = () => reject(new Error('Erro ao ler arquivo.'))
        reader.readAsDataURL(file)
      })

      const fileOtimizado = new File([compressedBlob], 'checkin.jpg', { type: 'image/jpeg' })

      const url = await uploadFotoUsuario(firebaseUser.uid, fileOtimizado, 'checkin')
      const historicoDias = { ...(usuarioDados.historicoDias || {}), [hojeStr]: 'treinou' }
      
      const xpGanho = 50
      const novoXpTotal = (usuarioDados.xp || 0) + xpGanho
      const novoXpTemporada = (usuarioDados.xpTemporada || 0) + xpGanho

      await atualizarUsuario({
        xp: novoXpTotal,
        xpTemporada: novoXpTemporada,
        mesTemporada: usuarioDados.mesTemporada || mesAtualStr,
        forca: (usuarioDados.forca || 0) + 10,
        resistencia: (usuarioDados.resistencia || 0) + 5,
        disciplina: (usuarioDados.disciplina || 0) + 3,
        checkinsTotal: (usuarioDados.checkinsTotal || 0) + 1,
        photoCheckinURL: url,
        historicoDias,
        dataUltimaAtividade: hojeStr,
      })

      toast('Check-in realizado! +50 XP')
    } catch (err) {
      console.error('Erro no check-in:', err)
      toast('Erro ao enviar foto: ' + (err.message || 'Tente novamente.'), 'error')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // Garante que só exibe as metas concluídas se forem do dia atual
  const metasConcluidas = (usuarioDados?.dataUltimaAtividade === hojeStr) ? (usuarioDados?.metasConcluidasHoje || []) : []

  return (
    <section className="space-y-5">
      {/* Card principal */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3 relative overflow-hidden">
        <div className="flex items-center gap-3">
          <Avatar photoURL={usuarioDados.photoURL} nome={usuarioDados.nome} xp={usuarioDados.xp} size="md" showBadge />
          <div className="flex-1">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="font-bold text-base text-white">{usuarioDados.nome}</h2>
                <span className="text-xs font-semibold text-brand">{rpg.titulo}</span>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-orange-400 block">
                  <i className="fa-solid fa-fire"></i> {usuarioDados.streak || 0} dias
                </span>
                <span className="text-[10px] text-gray-500">Sequência Atual</span>
              </div>
            </div>

            <div className="mt-2">
              <div className="flex justify-between text-[10px] text-gray-400 mb-1">
                <span>Nível {rpg.nivel}</span>
                <span>
                  {rpg.xpAtualNivel}/100 XP
                </span>
              </div>
              <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden">
                <div className="bg-brand h-full transition-all duration-500" style={{ width: `${rpg.xpAtualNivel}%` }}></div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-800/80 text-center text-xs">
          <div className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
            <span className="text-red-400 font-bold block">
              <i className="fa-solid fa-dumbbell"></i> {usuarioDados.forca || 0}
            </span>
            <span className="text-[9px] text-gray-500 uppercase">Força</span>
          </div>
          <div className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
            <span className="text-blue-400 font-bold block">
              <i className="fa-solid fa-heart-pulse"></i> {usuarioDados.resistencia || 0}
            </span>
            <span className="text-[9px] text-gray-500 uppercase">Resistência</span>
          </div>
          <div className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
            <span className="text-purple-400 font-bold block">
              <i className="fa-solid fa-brain"></i> {usuarioDados.disciplina || 0}
            </span>
            <span className="text-[9px] text-gray-500 uppercase">Disciplina</span>
          </div>
        </div>
      </div>

      {/* Check-in */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-brand uppercase tracking-wider">Check-in de Treino</span>
          <span className="text-xs text-gray-400">{nomeDiaHoje()}</span>
        </div>
        <input type="file" ref={fileInputRef} accept="image/*" capture="environment" className="hidden" onChange={handleCheckin} />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="w-full bg-brand/10 border border-brand text-brand font-bold p-3 rounded-lg text-sm flex items-center justify-center gap-2 hover:bg-brand hover:text-black transition-all disabled:opacity-50"
        >
          {uploading ? (
            <><i className="fa-solid fa-spinner fa-spin"></i> Enviando...</>
          ) : (
            <><i className="fa-solid fa-camera"></i> Foto na Academia (+50 XP | +10 Força | +5 Res | +3 Disc)</>
          )}
        </button>
      </div>

      {/* Resumo treino + metas */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-left">
          <p className="text-xs text-gray-400 font-bold mb-1">
            <i className="fa-solid fa-bullseye text-brand"></i> Objetivo:
          </p>
          <p className="text-xs text-brand font-semibold mb-2">{usuarioDados.objetivo || 'Saúde'}</p>
          <p className="text-xs text-gray-400 font-bold mb-1">
            <i className="fa-solid fa-dumbbell text-brand"></i> Treino Hoje:
          </p>
          <div className="text-xs text-gray-300 leading-relaxed max-h-20 overflow-y-auto">
            {treinoHoje().length === 0 ? (
              'Nenhum treino definido.'
            ) : (
              treinoHoje().map((ex, i) => <div key={i}>• {ex}</div>)
            )}
          </div>
        </div>
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
          <p className="text-xs text-gray-400 font-bold">
            <i className="fa-solid fa-list-check text-brand"></i> Metas do Dia:
          </p>
          <div className="space-y-1 text-[11px] text-gray-300">
            {METAS_DIARIAS.map((m) => (
              <div key={m.id} className="flex items-center gap-1.5">
                <i className={`fa-solid ${metasConcluidas.includes(m.id) ? 'fa-check text-brand' : 'fa-xmark text-red-500'}`}></i>
                <span className={metasConcluidas.includes(m.id) ? 'line-through text-gray-500' : ''}>{m.nome}</span>
              </div>
            ))}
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
              const isMe = d.id === firebaseUser.uid
              return (
                <div
                  key={d.id}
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
