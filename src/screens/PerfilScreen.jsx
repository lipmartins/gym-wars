import React, { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { db } from '../firebase'
import { doc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore'

export default function PerfilScreen() {
  const { firebaseUser, usuarioDados } = useAuth()
  const toast = useToast()

  const [novoApelido, setNovoApelido] = useState('')
  const [salvando, setSalvando] = useState(false)

  // Atualiza o input local quando os dados do usuário carregarem
  useEffect(() => {
    if (usuarioDados?.nickname) {
      setNovoApelido(usuarioDados.nickname)
    }
  }, [usuarioDados?.nickname])

  // Salvar Apelido Único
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
      return toast('Este já é o seu apelido atual.', 'info')
    }

    setSalvando(true)

    try {
      // Verificar se o apelido já existe
      const q = query(
        collection(db, 'usuarios'),
        where('nickname', '==', apelidoFormatado)
      )
      const querySnap = await getDocs(q)

      if (!querySnap.empty) {
        setSalvando(false)
        return toast('Ops! Este apelido já está em uso por outro usuário.', 'error')
      }

      // Salvar no Firestore
      await updateDoc(doc(db, 'usuarios', firebaseUser.uid), {
        nickname: apelidoFormatado
      })

      toast('Apelido alterado com sucesso!', 'success')
    } catch (err) {
      console.error(err)
      toast('Erro ao atualizar apelido.', 'error')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <section className="space-y-4 pb-8">
      <h2 className="text-2xl font-bold text-brand flex items-center gap-2">
        <i className="fa-solid fa-user"></i> Meu Perfil
      </h2>

      {/* Card Principal: Foto / Nome / Estatísticas */}
      <div className="bg-cardBg p-5 rounded-xl border border-gray-800 space-y-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 bg-gray-800 rounded-full border-2 border-brand flex items-center justify-center text-2xl font-bold text-brand shadow-lg">
            {(usuarioDados?.nome || usuarioDados?.nickname || 'U')[0].toUpperCase()}
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">
              {usuarioDados?.nome || 'Atleta GYMRPG'}
            </h3>
            <p className="text-xs text-brand font-semibold">
              @{usuarioDados?.nickname || 'sem_apelido'}
            </p>
            <p className="text-xs text-gray-400 mt-0.5">
              {firebaseUser?.email}
            </p>
          </div>
        </div>

        {/* Nível e XP */}
        <div className="bg-gray-900 p-3 rounded-lg border border-gray-800 flex items-center justify-between text-xs">
          <div>
            <span className="text-gray-400">Nível Atual:</span>
            <span className="ml-1 font-bold text-brand text-sm">Lvl {usuarioDados?.nivel || 1}</span>
          </div>
          <div>
            <span className="text-gray-400">XP Total:</span>
            <span className="ml-1 font-bold text-white text-sm">{usuarioDados?.xp || 0} XP</span>
          </div>
        </div>
      </div>

      {/* CARD: Alterar Apelido de Busca */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <div>
          <h3 className="font-bold text-white text-sm">Seu Apelido de Busca</h3>
          <p className="text-xs text-gray-400">
            Defina um apelido exclusivo para que seus amigos consigam te adicionar facilmente.
          </p>
        </div>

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
            className="w-full bg-brand text-black font-bold py-2.5 rounded-lg text-xs hover:opacity-90 disabled:opacity-50 transition-all"
          >
            {salvando ? 'Verificando e Salvando...' : 'Salvar Apelido'}
          </button>
        </form>
      </div>
    </section>
  )
}
