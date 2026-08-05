import React, { useRef, useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Avatar from '../components/Avatar'
import { calcularProgressoRPG, gerarIdConquistas } from '../utils/rpg'
import { CONQUISTAS } from '../constants'
import { db } from '../firebase'
import { collection, query, where, getDocs, doc, updateDoc, getDoc, setDoc } from 'firebase/firestore'
import { updateProfile } from 'firebase/auth'
import { supabase } from '../lib/supabase'

export default function PerfilScreen() {
  const { usuarioDados, firebaseUser, atualizarUsuario } = useAuth()
  const toast = useToast()
  const fileRef = useRef(null)

  const [uploading, setUploading] = useState(false)
  const [modalAberto, setModalAberto] = useState(false)
  const [novoApelido, setNovoApelido] = useState('')
  const [salvandoApelido, setSalvandoApelido] = useState(false)
  const [copiado, setCopiado] = useState(false)

  // Estados para o recorte e modal da foto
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

  // --- ARRASTE FLUIDO ---
  const handleStart = (clientX, clientY) => {
    setIsDragging(true)
    setDragStart({ x: clientX - offsetX, y: clientY - offsetY })
  }

  const handleMove = (clientX, clientY) => {
    if (!isDragging) return
    setOffsetX(clientX - dragStart.x)
    setOffsetY(clientY - dragStart.y)
  }

  useEffect(() => {
    const onMouseMove = (e) => handleMove(e.clientX, e.clientY)
    const onTouchMove = (e) => {
      if (e.touches.length === 1) handleMove(e.touches[0].clientX, e.touches[0].clientY)
    }
    const onEnd = () => setIsDragging(false)

    if (isDragging) {
      window.addEventListener('mousemove', onMouseMove)
      window.addEventListener('mouseup', onEnd)
      window.addEventListener('touchmove', onTouchMove, { passive: false })
      window.addEventListener('touchend', onEnd)
    }
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onEnd)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onEnd)
    }
  }, [isDragging, dragStart])

  // Botão Confirmar e Salvar o Recorte com mapeamento perfeito baseado no DOM
  const confirmarRecorteESalvar = async () => {
    if (!imageRef.current) return
    setUploading(true)
    setModalFotoAberto(false)

    try {
      const canvas = document.createElement('canvas')
      const outputSize = 400
      canvas.width = outputSize
      canvas.height = outputSize
      const ctx = canvas.getContext('2d')
      const img = imageRef.current

      const containerSize = 192 // w-48 do Tailwind (192px)
      const scaleFactor = outputSize / containerSize

      ctx.clearRect(0, 0, outputSize, outputSize)
      ctx.save()

      // Centro do canvas
      ctx.translate(outputSize / 2, outputSize / 2)
      ctx.scale(zoom, zoom)

      // Traduz considerando o deslocamento do usuário e o tamanho renderizado atual da imagem
      const currentDisplayWidth = img.clientWidth || containerSize
      const currentDisplayHeight = img.clientHeight || containerSize

      const drawX = (offsetX - (currentDisplayWidth - containerSize) / 2) * scaleFactor
      const drawY = (offsetY - (currentDisplayHeight - containerSize) / 2) * scaleFactor

      ctx.translate(drawX, drawY)

      const sourceWidth = img.naturalWidth
      const sourceHeight = img.naturalHeight

      ctx.drawImage(
        img,
        -sourceWidth / 2,
        -sourceHeight / 2,
        sourceWidth,
        sourceHeight
      )

      ctx.restore()

      canvas.toBlob(async (blob) => {
        if (!blob) throw new Error('Falha ao gerar imagem.')

        const reader = new FileReader()
        reader.readAsDataURL(blob)
        
        reader.onloadend = async () => {
          const base64Otimizado = reader.result

          try {
            const userRefAlt = doc(db, 'usuarios', firebaseUser.uid)
            const snapAlt = await getDoc(userRefAlt)
            
            if (snapAlt.exists()) {
              await updateDoc(userRefAlt, { photoURL: base64Otimizado, foto: base64Otimizado })
            } else {
              await setDoc(userRefAlt, { photoURL: base64Otimizado, foto: base64Otimizado }, { merge: true })
            }
          } catch (fbErr) {
            console.warn('Erro ao salvar no Firestore:', fbErr)
          }

          try {
            await supabase
              .from('profiles')
              .update({ photoURL: base64Otimizado, foto: base64Otimizado })
              .eq('id', firebaseUser.uid)
          } catch (supErr) {
            console.warn('Erro no fallback do Supabase:', supErr)
          }

          if (firebaseUser) {
            try {
              await updateProfile(firebaseUser, { photoURL: base64Otimizado })
            } catch (e) {
              console.warn(e)
            }
          }

          if (atualizarUsuario) {
            await atualizarUsuario({ photoURL: base64Otimizado, foto: base64Otimizado })
          }

          toast('Foto de perfil atualizada com sucesso!')
          setUploading(false)

          setTimeout(() => {
            window.location.reload()
          }, 800)
        }

      }, 'image/jpeg', 0.7)

    } catch (err) {
      console.error(err)
      toast('Erro ao salvar foto: ' + (err.message || ''), 'error')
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
        const jaExisteOutro = querySnap.docs.some(docSnap => docSnap.id !== firebaseUser.uid)
        if (jaExisteOutro) {
          setSalvandoApelido(false)
          return toast('Ops! Este apelido já está em uso.', 'error')
        }
      }

      const userRef = doc(db, 'usuarios', firebaseUser.uid)
      await updateDoc(userRef, { nickname: apelidoFormatado })

      try {
        await supabase.from('profiles').update({ nickname: apelidoFormatado }).eq('id', firebaseUser.uid)
      } catch (e) {
        console.warn(e)
      }

      if (atualizarUsuario) {
        await atualizarUsuario({ nickname: apelidoFormatado })
      }

      toast('Apelido alterado com sucesso!', 'success')
      setModalAberto(false)
      
      setTimeout(() => {
        window.location.reload()
      }, 800)
    } catch (err) {
      console.error(err)
      toast('Erro ao atualizar apelido.', 'error')
    } finally {
      setSalvandoApelido(false)
    }
  }

  const handleCompartilharPerfil = async () => {
    if (!usuarioDados?.nickname) return

    const urlConvite = `${window.location.origin}/?convite=${usuarioDados.nickname}`

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Treine comigo!',
          text: `Vem treinar comigo no app! Me adicione por este link:`,
          url: urlConvite,
        })
        return
      } catch (err) {
        if (err.name !== 'AbortError') console.error(err)
      }
    }

    navigator.clipboard.writeText(urlConvite)
    setCopiado(true)
    toast('Link de convite copiado para a área de transferência!', 'success')
    setTimeout(() => setCopiado(false), 3000)
  }

  return (
    <section className="space-y-5 pb-8 relative">
      <h2 className="text-2xl font-bold text-brand">Perfil do Personagem</h2>

      <div className="bg-cardBg p-5 rounded-xl border border-gray-800 text-center space-y-3 relative">
        <div className="inline-block relative cursor-pointer" onClick={() => !uploading && fileRef.current?.click()}>
          <Avatar photoURL={usuarioDados.photoURL || usuarioDados.foto} nome={usuarioDados.nome} size="lg" />
          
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

      <button
        onClick={handleCompartilharPerfil}
        className="w-full bg-cardBg border border-gray-800 hover:border-brand/40 p-3.5 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-white transition-all shadow-md active:scale-98"
      >
        <i className={`fa-solid ${copiado ? 'fa-check text-brand' : 'fa-share-nodes text-brand'}`}></i>
        {copiado ? 'Link Copiado!' : 'Convidar Amigo / Compartilhar Perfil'}
      </button>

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

      {modalFotoAberto && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-start p-4 overflow-y-auto">
          <div className="w-full max-w-sm flex justify-between items-center text-white pb-3 pt-2">
            <h3 className="font-bold text-sm text-brand">Ajustar e Recortar Foto</h3>
            <button onClick={() => setModalFotoAberto(false)} className="text-gray-400 hover:text-white text-lg px-2 py-1">✕</button>
          </div>

          <div 
            className="relative w-48 h-48 rounded-full overflow-hidden border-4 border-brand shadow-2xl cursor-grab active:cursor-grabbing bg-gray-900 flex items-center justify-center select-none my-2 shrink-0"
            onMouseDown={(e) => handleStart(e.clientX, e.clientY)}
            onTouchStart={(e) => {
              if (e.touches.length === 1) handleStart(e.touches[0].clientX, e.touches[0].clientY)
            }}
          >
            {imagemTempSrc && (
              <img
                ref={imageRef}
                src={imagemTempSrc}
                alt="Recorte"
                onLoad={(e) => {
                  const target = e.currentTarget
                  // Ajusta a proporção inicial da imagem para preencher de forma ideal o container de 192px
                  const ratio = target.naturalWidth / target.naturalHeight
                  if (ratio > 1) {
                    target.style.height = '192px'
                    target.style.width = 'auto'
                  } else {
                    target.style.width = '192px'
                    target.style.height = 'auto'
                  }
                }}
                className="absolute max-none pointer-events-none object-cover"
                style={{
                  transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`,
                  transformOrigin: 'center center'
                }}
              />
            )}
            <div className="absolute inset-0 border-2 border-white/20 rounded-full pointer-events-none"></div>
          </div>

          <p className="text-[11px] text-gray-400 text-center mb-3">Arraste a imagem para centralizar</p>

          <div className="w-full max-w-xs space-y-1 bg-gray-900/90 p-3 rounded-xl border border-gray-800 mb-4 shrink-0">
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

          <div className="w-full max-w-xs flex gap-3 pb-6 shrink-0">
            <button
              type="button"
              onClick={() => setModalFotoAberto(false)}
              className="w-1/2 bg-gray-800 text-gray-300 font-bold py-3 rounded-xl text-xs hover:bg-gray-700 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmarRecorteESalvar}
              className="w-1/2 bg-brand text-black font-bold py-3 rounded-xl text-xs hover:opacity-90 shadow-lg transition-transform active:scale-95"
            >
              Salvar Foto
            </button>
          </div>
        </div>
      )}

      {modalAberto && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-cardBg border border-gray-800 p-5 rounded-2xl w-full max-w-sm space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2">
              <h3 className="font-bold text-white text-base">Alterar Apelido</h3>
              <button type="button" onClick={() => setModalAberto(false)} className="text-gray-400 hover:text-white text-sm">✕</button>
            </div>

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

