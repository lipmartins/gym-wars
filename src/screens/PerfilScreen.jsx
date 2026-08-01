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
    
    // Formatando: minúsculas, sem @ e sem espaços
    const apelidoFormatado = novoApelido
      .replace('@', '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')

    // Validações básicas
    if (!apelidoFormatado) {
      return toast('Digite um apelido válido!', 'error')
    }

    if (apelidoFormatado.length < 3) {
      return toast('O apelido deve ter pelo menos 3 caracteres.', 'error')
    }

    // Se não alterou o apelido atual, não precisa validar no banco
    if (apelidoFormatado === usuarioDados?.nickname) {
      return toast('Este já é o seu apelido atual.', 'info')
    }

    setSalvando(true)

    try {
      // 🔎 PASSO 1: Verificar se o apelido já existe no Firestore
      const q = query(
        collection(db, 'usuarios'),
        where('nickname', '==', apelidoFormatado)
      )
      
      const querySnap = await getDocs(q)

      // Se encontrou algum documento, significa que o apelido já está ocupado
      if (!querySnap.empty) {
        setSalvando(false)
        return toast('Ops! Este apelido já está em uso por outro usuário.', 'error')
      }

      // 💾 PASSO 2: Apelido disponível! Salva no perfil do usuário
      await updateDoc(doc(db, 'usuarios', firebaseUser.uid), {
        nickname: apelidoFormatado
      })

      toast('Apelido alterado com sucesso!', 'success')
    } catch (err) {
      console.error("Erro ao salvar apelido:", err)
      toast('Erro ao atualizar apelido.', 'error')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
      <h3 className="font-bold text-white text-sm">Seu Apelido Exclusivo</h3>
      <p className="text-xs text-gray-400">
        Seus amigos usarão este apelido para te encontrar e te adicionar aos clãs.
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
          />
        </div>

        <button
          type="submit"
          disabled={salvando}
          className="w-full bg-brand text-black font-bold py-2.5 rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
        >
          {salvando ? 'Verificando e Salvando...' : 'Salvar Apelido'}
        </button>
      </form>
    </div>
  )
}
