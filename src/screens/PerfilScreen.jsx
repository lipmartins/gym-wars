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

  // Preenche o input quando abre o modal
  const abrirModalEditar = () => {
    setNovoApelido(usuarioDados?.nickname || '')
    setModalAberto(true)
  }

  if (!usuarioDados) return null

  const rpg = calcularProgressoRPG(usuarioDados.xp || 0)
  const conquistasIds = gerarIdConquistas(usuarioDados)

  // Upload da foto de perfil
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

  // Alterar apelido com validação
  const handleSalvarApelido = async (e) => {
    e.preventDefault()

    const apelidoFormatado = novoApelido
      .replace('@', '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')

    if (!apelidoFormatado) {
      return toast('Digite um apelido válido!', 'error')
    }

    if (apelidoFormatado.length < 3) {
      return toast('O apelido deve ter pelo menos 3 caracteres.', 'error')
    }

    if (apelidoFormatado === usuarioDados?.nickname) {
      setModalAberto(false)
      return
    }

    setSalvandoApelido(true)

    try {
      // 1. Verifica se já existe o nickname
      const q = query(
        collection(db, 'usuarios'),
        where('nickname', '==', apelidoFormatado)
      )
      const querySnap = await getDocs(q)

      if (!querySnap.empty) {
        setSalvandoApelido(false)
        return toast('Ops! Este apelido já está em uso por outro usuário.', 'error')
      }

      // 2. Atualiza no Firestore e no App
      await updateDoc(doc(db, 'usuarios', firebaseUser.uid), {
        nickname: apelidoFormatado
      })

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
            {uploading ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-camera"></i>}
          </div>
          <span className="absolute top-0 right-0 bg-brand text-black font-black text-[10px] px-2 py-0.5 rounded-full">
            Lvl {rpg.nivel}
          </span>
        </div>
        <input type="file" ref={fileRef} accept="image/*" className="hidden" onChange={handleAvatar} />

        <div>
          <h3 className="text-xl font-bold text-white">{usuarioDados.nome}</h3>
          
          {/* Apelido com o ícone do lápis para editar */}
          <div className="flex items-center justify-center gap-2 mt-0.5">
            <p className="text-xs text-gray-400">@{usuarioDados.nickname}</p>
            <button
              onClick={abrirModalEditar}
              className="text-gray-400 hover:text-brand transition-colors p-1"
              title="Editar apelido"
            >
              <i className="fa-solid fa-pen text-xs"></i>
            </button>
          </div>

          <span className="inline-block mt-2 text-xs font-bold text-brand bg-brand/10 border border-brand/30 px-3 py-1 rounded-full">
            {rpg.titulo}
          </span>
        </div>

        {/* Estatísticas do Personagem */}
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

      {/* MODAL / POPUP: Editar Apelido */}
      {modalAberto && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-cardBg border border-gray-800 p-5 rounded-2xl w-full max-w-sm space-y-4 shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between border-b border-gray-800 pb-2">
              <h3 className="font-bold text-white text-base">Alterar Apelido</h3>
              <button
                onClick={() => setModalAberto(false)}
                className="text-gray-400 hover:text-white text-sm"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <p className="text-xs text-gray-400">
              Escolha um apelido exclusivo. Seus amigos poderão usá-lo para te encontrar.
            </p>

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
                <button
                  type="button"
                  onClick={() => setModalAberto(false)}
                  className="w-1/2 bg-gray-800 text-gray-300 font-bold py-2 rounded-lg text-xs hover:bg-gray-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoApelido}
                  className="w-1/2 bg-brand text-black font-bold py-2 rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
                >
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
