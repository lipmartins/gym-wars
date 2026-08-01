import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { db } from '../firebase'
import { doc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore'

export default function PerfilScreen() {
  const { firebaseUser, usuarioDados } = useAuth()
  const toast = useToast()

  const [novoApelido, setNovoApelido] = useState(usuarioDados?.nickname || '')
  const [salvando, setSalvando] = useState(false)

  const handleSalvarApelido = async (e) => {
    e.preventDefault()
    const apelidoFormatado = novoApelido.trim().toLowerCase().replace(/\s+/g, '_')

    if (!apelidoFormatado) {
      return toast('Digite um apelido válido!', 'error')
    }

    if (apelidoFormatado.length < 3) {
      return toast('O apelido deve ter pelo menos 3 caracteres.', 'error')
    }

    setSalvando(true)
    try {
      // 1. Verifica se já existe alguém usando esse apelido exato
      const q = query(
        collection(db, 'usuarios'),
        where('nickname', '==', apelidoFormatado)
      )
      const querySnap = await getDocs(q)

      // Se encontrou alguém e não é o próprio usuário
      const jaExiste = querySnap.docs.some(docSnap => docSnap.id !== firebaseUser.uid)
      if (jaExiste) {
        setSalvando(false)
        return toast('Este apelido já está em uso por outro usuário!', 'error')
      }

      // 2. Atualiza no Firestore
      await updateDoc(doc(db, 'usuarios', firebaseUser.uid), {
        nickname: apelidoFormatado
      })

      toast('Apelido atualizado com sucesso!', 'success')
    } catch (err) {
      console.error(err)
      toast('Erro ao atualizar apelido.', 'error')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold text-brand flex items-center gap-2">
        <i className="fa-solid fa-user"></i> Meu Perfil
      </h2>

      {/* Card de Configuração de Apelido */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-white text-sm">Seu Apelido de Busca</h3>
        <p className="text-xs text-gray-400">
          Escolha um apelido curto e fácil para seus amigos te encontrarem e adicionarem.
        </p>

        <form onSubmit={handleSalvarApelido} className="space-y-3">
          <div className="relative">
            <span className="absolute left-3 top-3 text-gray-500 text-sm font-bold">@</span>
            <input
              type="text"
              placeholder="ex: filipe_fit"
              value={novoApelido}
              onChange={(e) => setNovoApelido(e.target.value)}
              className="w-full bg-gray-900 border border-gray-700 pl-8 pr-3 py-2.5 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            />
          </div>

          <button
            type="submit"
            disabled={salvando}
            className="w-full bg-brand text-black font-bold py-2.5 rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
          >
            {salvando ? 'Salvando...' : 'Salvar Apelido'}
          </button>
        </form>
      </div>
    </section>
  )
}
