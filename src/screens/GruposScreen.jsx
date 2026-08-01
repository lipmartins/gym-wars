import React, { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { db } from '../firebase'
import { collection, addDoc, onSnapshot, query, where, updateDoc, doc, arrayUnion, arrayRemove } from 'firebase/firestore'
import { buscarUsuarioPorNick } from '../utils/firestoreHelpers'

export default function GruposScreen({ onNavigate }) {
  const { firebaseUser, usuarioDados } = useAuth()
  const toast = useToast()
  
  const [nomeGrupo, setNomeGrupo] = useState('')
  const [grupos, setGrupos] = useState([])
  const [loading, setLoading] = useState(false)
  const [grupoSelecionado, setGrupoSelecionado] = useState(null)
  const [nickParaConvidar, setNickParaConvidar] = useState('')

  // Carregar os grupos do usuário em tempo real
  useEffect(() => {
    if (!firebaseUser?.uid) return

    const q = query(
      collection(db, 'grupos'),
      where('membros', 'array-contains', firebaseUser.uid)
    )

    const unsub = onSnapshot(q, (snapshot) => {
      const lista = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
      setGrupos(lista)
      
      // Se tiver grupo selecionado, atualiza os dados dele em tempo real também
      if (grupoSelecionado) {
        const atualizado = lista.find(g => g.id === grupoSelecionado.id)
        if (atualizado) setGrupoSelecionado(atualizado)
      }
    })

    return () => unsub()
  }, [firebaseUser?.uid])

  // Criar novo Clã/Grupo
  const handleCriarGrupo = async (e) => {
    e.preventDefault()
    if (!nomeGrupo.trim()) return

    setLoading(true)
    try {
      await addDoc(collection(db, 'grupos'), {
        nome: nomeGrupo.trim(),
        criadorUid: firebaseUser.uid,
        membros: [firebaseUser.uid],
        criadoEm: new Date().toISOString()
      })

      setNomeGrupo('')
      toast('Clã criado com sucesso!', 'success')
    } catch (err) {
      toast('Erro ao criar clã.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Adicionar Membro ao Clã por Nickname
  const handleAdicionarMembro = async (e) => {
    e.preventDefault()
    if (!nickParaConvidar.trim() || !grupoSelecionado) return

    try {
      const usuarioEncontrado = await buscarUsuarioPorNick(nickParaConvidar.trim())
      if (!usuarioEncontrado) return toast('Usuário não encontrado!', 'error')

      if (grupoSelecionado.membros.includes(usuarioEncontrado.id)) {
        return toast('Usuário já faz parte deste clã!', 'error')
      }

      await updateDoc(doc(db, 'grupos', grupoSelecionado.id), {
        membros: arrayUnion(usuarioEncontrado.id)
      })

      setNickParaConvidar('')
      toast('Membro adicionado ao Clã!', 'success')
    } catch (err) {
      toast('Erro ao adicionar membro.', 'error')
    }
  }

  // Remover Membro do Clã
  const handleRemoverMembro = async (membroUid) => {
    if (!grupoSelecionado) return
    if (!window.confirm('Tem certeza que deseja remover este membro do clã?')) return

    try {
      await updateDoc(doc(db, 'grupos', grupoSelecionado.id), {
        membros: arrayRemove(membroUid)
      })
      toast('Membro removido do clã.', 'info')
    } catch (err) {
      toast('Erro ao remover membro.', 'error')
    }
  }

  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold text-brand flex items-center gap-2">
        <i className="fa-solid fa-shield-cat"></i> Clãs & Grupos
      </h2>

      {/* Form Criar Clã */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-white text-sm">Criar novo Clã</h3>
        <form onSubmit={handleCriarGrupo} className="flex gap-2">
          <input
            type="text"
            placeholder="Nome do Clã"
            value={nomeGrupo}
            onChange={(e) => setNomeGrupo(e.target.value)}
            className="flex-1 bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
          />
          <button
            type="submit"
            disabled={loading}
            className="bg-brand text-black font-bold px-4 py-2 rounded-lg text-xs disabled:opacity-50"
          >
            + Criar
          </button>
        </form>
      </div>

      {/* Lista de Clãs */}
      <div className="space-y-3">
        <h3 className="font-bold text-gray-300 text-sm">Seus Clãs</h3>
        {grupos.length === 0 ? (
          <p className="text-xs text-gray-500">Você ainda não participa de nenhum clã.</p>
        ) : (
          <div className="space-y-3">
            {grupos.map((grupo) => (
              <div key={grupo.id} className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-white text-base">{grupo.nome}</h4>
                    <p className="text-xs text-gray-400">{grupo.membros?.length || 0} membros</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() =>
                        setGrupoSelecionado(grupoSelecionado?.id === grupo.id ? null : grupo)
                      }
                      className="bg-gray-800 text-gray-300 text-xs px-3 py-1.5 rounded-lg border border-gray-700 hover:text-white"
                    >
                      <i className="fa-solid fa-users-gear mr-1"></i>
                      {grupoSelecionado?.id === grupo.id ? 'Ocultar' : 'Membros'}
                    </button>
                    <button
                      onClick={() =>
                        onNavigate('chat', {
                          tipo: 'grupo',
                          id: grupo.id,
                          nome: grupo.nome
                        })
                      }
                      className="bg-brand text-black font-bold text-xs px-3 py-1.5 rounded-lg hover:opacity-90"
                    >
                      Entrar no Chat
                    </button>
                  </div>
                </div>

                {/* Painel de Gestão de Membros (Exibido ao clicar em 'Membros') */}
                {grupoSelecionado?.id === grupo.id && (
                  <div className="pt-3 border-t border-gray-800 space-y-3">
                    {/* Formulário Adicionar Membro */}
                    <form onSubmit={handleAdicionarMembro} className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Nickname do usuário"
                        value={nickParaConvidar}
                        onChange={(e) => setNickParaConvidar(e.target.value)}
                        className="flex-1 bg-gray-900 border border-gray-700 px-3 py-1.5 rounded text-xs text-white focus:outline-none focus:border-brand"
                      />
                      <button
                        type="submit"
                        className="bg-brand/20 text-brand border border-brand/50 font-bold px-3 py-1.5 rounded text-xs hover:bg-brand/30"
                      >
                        + Adicionar
                      </button>
                    </form>

                    {/* Lista de Membros para Remover */}
                    <div className="space-y-1">
                      <p className="text-[10px] text-gray-400 font-bold uppercase">Integrantes:</p>
                      {grupo.membros.map((membroUid) => (
                        <div
                          key={membroUid}
                          className="flex items-center justify-between bg-gray-900/60 px-3 py-1.5 rounded text-xs border border-gray-800"
                        >
                          <span className="text-gray-300">
                            {membroUid === firebaseUser.uid ? 'Você' : `ID: ...${membroUid.slice(-4)}`}
                          </span>
                          {/* Botão de Remover visível se for o criador do clã */}
                          {grupo.criadorUid === firebaseUser.uid && membroUid !== firebaseUser.uid && (
                            <button
                              onClick={() => handleRemoverMembro(membroUid)}
                              className="text-red-400 hover:text-red-300 text-[11px]"
                              title="Remover do Clã"
                            >
                              <i className="fa-solid fa-user-minus"></i> Remover
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
