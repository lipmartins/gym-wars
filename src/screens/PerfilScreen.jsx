import React, { useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Avatar from '../components/Avatar'
import { calcularProgressoRPG, gerarIdConquistas } from '../utils/rpg'
import { CONQUISTAS } from '../constants'
import { uploadFotoUsuario } from '../utils/photoStorage'

export default function PerfilScreen() {
  const { usuarioDados, firebaseUser, atualizarUsuario } = useAuth()
  const toast = useToast()
  const fileRef = useRef(null)
  const [uploading, setUploading] = useState(false)

  if (!usuarioDados) return null
  const rpg = calcularProgressoRPG(usuarioDados.xp || 0)
  const conquistasIds = gerarIdConquistas(usuarioDados)

  const handleAvatar = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const url = await uploadFotoUsuario(firebaseUser.uid, file, 'avatar')
      await atualizarUsuario({ photoURL: url })
      toast('Foto de perfil atualizada!')
    } catch (err) {
      toast('Erro ao atualizar foto: ' + (err.message || ''), 'error')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-bold text-brand">Perfil do Personagem</h2>

      <div className="bg-cardBg p-5 rounded-xl border border-gray-800 text-center space-y-3 relative">
        <div className="inline-block relative cursor-pointer" onClick={() => !uploading && fileRef.current?.click()}>
          <Avatar photoURL={usuarioDados.photoURL} nome={usuarioDados.nome} xp={usuarioDados.xp} size="lg" />
          <div className="absolute bottom-0 right-0 bg-brand text-black p-1.5 rounded-full text-xs shadow-lg hover:scale-110 transition-transform">
            {uploading ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-camera"></i>}
          </div>
          <span className="absolute top-0 right-0 bg-brand text-black font-black text-[10px] px-2 py-0.5 rounded-full">
            Lvl {rpg.nivel}
          </span>
        </div>
        <input type="file" ref={fileRef} accept="image/*" className="hidden" onChange={handleAvatar} />

        <div>
          <h3 className="text-xl font-bold text-white">{usuarioDados.nome}</h3>
          <p className="text-xs text-gray-400">@{usuarioDados.nickname}</p>
          <span className="inline-block mt-1 text-xs font-bold text-brand bg-brand/10 border border-brand/30 px-3 py-1 rounded-full">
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

      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-gray-300 text-sm">
          <i className="fa-solid fa-award text-brand"></i> Galeria de Conquistas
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
    </section>
  )
}
