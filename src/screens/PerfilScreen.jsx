import React, { useRef, useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Avatar from '../components/Avatar'
import { calcularProgressoRPG, gerarIdConquistas } from '../utils/rpg'
import { CONQUISTAS } from '../constants'
import { uploadFotoUsuario } from '../utils/photoStorage'
import { db } from '../firebase'
import { collection, query, where, getDocs, doc, updateDoc } from 'firebase/firestore'

export default function PerfilScreen() {
  const { usuarioDados, firebaseUser, atualizarUsuario } = useAuth()
  const toast = useToast()
  const fileRef = useRef(null)

  const [uploading, setUploading] = useState(false)
  const [modalAberto, setModalAberto] = useState(false)
  const [novoApelido, setNovoApelido] = useState('')
  const [salvandoApelido, setSalvandoApelido] = useState(false)

  // Estados para o recorte da foto
  const [modalFotoAberto, setModalFotoAberto] = useState(false)
  const [imagemTempSrc, setImagemTempSrc] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [offsetX, setOffsetX] = useState(0)
  const [offsetY, setOffsetY] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const imageRef = useRef(null)

  useEffect(() => {
    if (usuarioDados?.nickname) {
      setNovoApelido(usuarioDados.nickname)
    }
  }, [usuarioDados?.nickname])

  if (!usuarioDados) return null

  const rpg = calcularProgressoRPG(usuarioDados.xp || 0)
  const conquistasIds = gerarIdConquistas(usuarioDados)

  // 1. Quando seleciona o arquivo da galeria
  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      setImagemTempSrc(reader.result)
      setZoom(1)
      setOffsetX(0)
      setOffsetY(0)
      setModalFotoAberto(true)
    }
    reader.readAsDataURL(file)

    if (fileRef.current) fileRef.current.value = ''
  }

  // Controles de arraste para centralizar o recorte
  const handleMouseDown = (e) => {
    setIsDragging(true)
    setDragStart({ x: e.clientX - offsetX, y: e.clientY - offsetY })
  }

  const handleMouseMove = (e) => {
    if (!isDragging) return
    setOffsetX(e.clientX - dragStart.x)
    setOffsetY(e.clientY - dragStart.y)
  }

  const handleMouseUp = () => {
    setIsDragging(false)
  }

  // Touch para celular
  const handleTouchStart = (e) => {
    if (e.touches.length === 1) {
      setIsDragging(true)
      setDragStart({ x: e.touches[0].clientX - offsetX, y: e.touches[0].clientY - offsetY })
    }
  }

  const handleTouchMove = (e) => {
    if (!isDragging || e.touches.length !== 1) return
    setOffsetX(e.touches[0].clientX - dragStart.x)
    setOffsetY(e.touches[0].clientY - dragStart.y)
  }

  const handleTouchEnd = () => {
    setIsDragging(false)
  }

  // 2. Processa o recorte via Canvas e envia para o Storage/Firestore
  const confirmarRecorteESalvar = async () => {
    if (!imageRef.current) return
    setUploading(true)
    setModalFotoAberto(false)

    try {
      const canvas = document.createElement('canvas')
      const size = 400 // Tamanho final da imagem otimizada
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')

      const img = imageRef.current

      ctx.clearRect(0, 0, size, size)
      ctx.save()
      ctx.translate(size / 2 + offsetX, size / 2 + offsetY)
      ctx.scale(zoom, zoom)
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
      ctx.restore()

      canvas.toBlob(async (blob) => {
        if (!blob) {
          throw new Error('Falha ao gerar imagem recortada.')
        }

        const fileRecortado = new File([blob], 'perfil.jpg', { type: 'image/jpeg' })

        // Envia para o storage e atualiza o Auth / Firestore
        const url = await uploadFotoUsuario(firebaseUser.uid, fileRecortado, 'avatar')
        
        await updateDoc(doc(db, 'usuarios', firebaseUser.uid), { photoURL: url })
        await atualizarUsuario({ photoURL: url })

        toast('Foto de perfil atualizada com sucesso!')
        setUploading(false)
      }, 'image/jpeg', 0.9)

    } catch (err) {
      console.error(err)
      toast('Erro ao recortar/enviar foto: ' + (err.message || ''), 'error')
      setUploading(false)
    }
  }

  const handleSalvarApelido = async (e) => {
    e.preventDefault()
    const apelidoFormatado = novoApelido.replace('@', '').trim().toLowerCase().replace(/\s+/g, '_')

    if (!apelidoFormatado || apelidoFormatado.length < 3) {
      return toast('O apelido deve ter pelo menos 3 caracteres.', 'error')
    }

    if (apelidoFormatado === usuarioDados?.nickname) {
      setModalAberto(false)
      return
    }

    setSalvandoApelido(true)
    try {
      const q = query(collection(db, 'usuarios'), where('nickname', '==', apelidoFormatado))
      const querySnap = await getDocs(q)

      if (!querySnap.empty) {
        setSalvandoApelido(false)
        return toast('Ops! Este apelido já está em uso.', 'error')
      }

      await updateDoc(doc(db, 'usuarios', firebaseUser.uid), { nickname: apelidoFormatado })
      if (atualizarUsuario) {
        await atualizarUsuario({ nickname: apelidoFormatado })
      }

      toast('Apelido alterado com sucesso!', 'success')
      setModalAberto(false)
    } catch (err) {
      console.error(err)
      toast('Erro ao atualizar apelido.', 'error')
    } finally {
      setSalvandoApelido(false)
    }
  }

  return (
    <section className="space-y-5 pb-8 relative">
      <h2 className="text-2xl font-bold text-brand">Perfil do Personagem</h2>

      {/* Card Principal do Perfil */}
      <div className="bg-cardBg p-5 rounded-xl border border-gray-800 text-center space-y-3 relative">
        <div className="inline-block relative cursor-pointer" onClick={() => !uploading && fileRef.current?.click()}>
          <Avatar photoURL={usuarioDados.photoURL} nome={usuarioDados.nome} xp={usuarioDados.xp} size="lg" />
          <div className="absolute bottom-0 right-0 bg-brand text-black p-1.5 rounded-full text-xs shadow-lg hover:scale-110 transition-transform">
            {uploading ? '⏳' : '📷'}
          </div>
          <span className="absolute top-0 right-0 bg-brand text-black font-black text-[10px] px-2 py-0.5 rounded-full">
            Lvl {rpg.nivel}
          </span>
        </div>
        <input type="file" ref={fileRef} accept="image/*" className="hidden" onChange={handleFileSelect} />

        <div>
          <h3 className="text-xl font-bold text-white">{usuarioDados.nome}</h3>
          
          <div className="flex items-center justify-center gap-1.5 mt-1">
            <p className="text-xs text-gray-400">@{usuarioDados.nickname || 'sem_apelido'}</p>
            <button
              type="button"
              onClick={() => {
                setNovoApelido(usuarioDados?.nickname || '')
                setModalAberto(true)
              }}
              className="text-gray-400 hover:text-brand transition-colors text-xs px-1 py-0.5 rounded"
              title="Editar apelido"
            >
              ✏️
            </button>
          </div>

          <span className="inline-block mt-2 text-xs font-bold text-brand bg-brand/10 border border-brand/30 px-3 py-1 rounded-full">
            {rpg.titulo}
          </span>
        </div>

        {/* Estatísticas */}
        <div className="grid grid-cols-2 gap-2 text-left pt-3 border-t border-gray-800 text-xs">
          <div>
            <span className="text-gray-400">🔥 Sequência:</span> <b className="text-white">{usuarioDados.streak || 0} dias</b>
          </div>
          <div>
            <span className="text-gray-400">⚡ Melhor:</span> <b className="text-white">{usuarioDados.bestStreak || 0} dias</b>
          </div>
          <div>
            <span className="text-gray-400">📸 Check-ins:</span> <b className="text-white">{usuarioDados.checkinsTotal || 0}</b>
          </div>
          <div>
            <span className="text-gray-400">🏋️ Treinos:</span> <b className="text-white">{usuarioDados.treinosTotal || 0}</b>
          </div>
        </div>
      </div>

      {/* Galeria de Conquistas */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-gray-300 text-sm flex items-center gap-2">
          🏆 Galeria de Conquistas
        </h3>
        <div className="grid grid-cols-4 gap-2 text-center text-[10px]">
          {CONQUISTAS.map((c) => {
            const desbloqueada = conquistasIds.includes(c.id)
            return (
              <div
                key={c.id}
                className={`p-2 rounded-lg border flex flex-col items-center gap-1 ${
                  desbloqueada ? 'bg-brand/10 border-brand/40' : 'bg-gray-900/50 border-gray-800 opacity-40'
                }`}
                title={c.desc}
              >
                <i className={`fa-solid ${c.icon} text-lg ${desbloqueada ? 'text-brand' : 'text-gray-600'}`}></i>
                <span className={desbloqueada ? 'text-brand font-bold' : 'text-gray-500'}>{c.titulo}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* MODAL DE RECORTE DA FOTO */}
      {modalFotoAberto && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-between p-4">
          <div className="w-full max-w-sm flex justify-between items-center text-white py-2">
            <h3 className="font-bold text-sm">Ajustar Foto de Perfil</h3>
            <button onClick={() => setModalFotoAberto(false)} className="text-gray-400 hover:text-white text-lg">✕</button>
          </div>

          {/* Área circular de visualização do recorte */}
          <div 
            className="relative w-64 h-64 rounded-full overflow-hidden border-4 border-brand shadow-2xl cursor-grab active:cursor-grabbing bg-gray-900 flex items-center justify-center select-none"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {imagemTempSrc && (
              <img
                ref={imageRef}
                src={imagemTempSrc}
                alt="Recorte"
                className="absolute max-none pointer-events-none"
                style={{
                  transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`,
                  transformOrigin: 'center center'
                }}
              />
            )}
            <div className="absolute inset-0 border border-white/20 rounded-full pointer-events-none"></div>
          </div>

          <p className="text-[11px] text-gray-400 text-center">Arraste para mover e use o controle abaixo para zoom</p>

          {/* Controle de Zoom */}
          <div className="w-full max-w-xs space-y-2 bg-gray-900/80 p-3 rounded-xl border border-gray-800">
            <div className="flex justify-between text-xs text-gray-400">
              <span>Zoom</span>
              <span>{zoom.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="3"
              step="0.1"
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="w-full accent-brand cursor-pointer"
            />
          </div>

          {/* Botões de Ação */}
          <div className="w-full max-w-xs flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalFotoAberto(false)}
              className="w-1/2 bg-gray-800 text-gray-300 font-bold py-2.5 rounded-xl text-xs hover:bg-gray-700"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmarRecorteESalvar}
              className="w-1/2 bg-brand text-black font-bold py-2.5 rounded-xl text-xs hover:opacity-90 shadow-lg"
            >
              Salvar Foto
            </button>
          </div>
        </div>
      )}

      {/* MODAL POPUP: Editar Apelido */}
      {modalAberto && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-cardBg border border-gray-800 p-5 rounded-2xl w-full max-w-sm space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2">
              <h3 className="font-bold text-white text-base">Alterar Apelido</h3>
              <button type="button" onClick={() => setModalAberto(false)} className="text-gray-400 hover:text-white text-sm">✕</button>
            </div>

            <p className="text-xs text-gray-400">Escolha um apelido exclusivo para te encontrarem.</p>

            <form onSubmit={handleSalvarApelido} className="space-y-3">
              <div className="relative">
                <span className="absolute left-3 top-3 text-gray-500 text-sm font-bold">@</span>
                <input
                  type="text"
                  placeholder="filipe_fit"
                  value={novoApelido}
                  onChange={(e) => setNovoApelido(e.target.value)}
                  className="w-full bg-gray-900 border border-gray-700 pl-8 pr-3 py-2.5 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
                  autoFocus
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setModalAberto(false)} className="w-1/2 bg-gray-800 text-gray-300 font-bold py-2 rounded-lg text-xs hover:bg-gray-700">
                  Cancelar
                </button>
                <button type="submit" disabled={salvandoApelido} className="w-1/2 bg-brand text-black font-bold py-2 rounded-lg text-xs hover:opacity-90 disabled:opacity-50">
                  {salvandoApelido ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
