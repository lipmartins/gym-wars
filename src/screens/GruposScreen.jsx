import React, { useState, useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { db } from '../firebase'
import { 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  where, 
  updateDoc, 
  doc, 
  deleteDoc, 
  arrayUnion, 
  arrayRemove, 
  getDoc 
} from 'firebase/firestore'
import { buscarUsuarioPorNick, nomeExibicao } from '../utils/firestoreHelpers'

export default function GruposScreen({ onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const toast = useToast()
  
  const [nomeGrupo, setNomeGrupo] = useState('')
  const [grupos, setGrupos] = useState([])
  const [meusAmigosDetalhe, setMeusAmigosDetalhe] = useState([])
  const [loading, setLoading] = useState(false)
  const [grupoSelecionado, setGrupoSelecionado] = useState(null)
  const [nickParaConvidar, setNickParaConvidar] = useState('')

  // Espelho de grupoSelecionado para uso dentro do onSnapshot sem
  // incluí-lo nas dependências (evitaria recriar a escuta em loop)
  const grupoSelecionadoRef = useRef(null)
  useEffect(() => {
    grupoSelecionadoRef.current = grupoSelecionado
  }, [grupoSelecionado])

  const amigosUids = usuarioDados?.amigos || []

  // Carregar dados detalhados da lista de amigos
  useEffect(() => {
    let mounted = true

    async function loadAmigos() {
      if (!amigosUids.length) {
        if (mounted) setMeusAmigosDetalhe([])
        return
      }

      try {
        const promises = amigosUids.map((uid) => getDoc(doc(db, 'users', uid)))
        const snapshots = await Promise.all(promises)
        
        const lista = snapshots
          .filter((snap) => snap.exists())
          .map((snap) => ({ id: snap.id, ...snap.data() }))

        if (mounted) setMeusAmigosDetalhe(lista)
      } catch (err) {
        console.error("Erro ao carregar lista de amigos:", err)
      }
    }

    loadAmigos()
    return () => { mounted = false }
  }, [JSON.stringify(amigosUids)])

  // Carregar os grupos do usuário em tempo real
  useEffect(() => {
    if (!user?.uid) return

    const q = query(
      collection(db, 'grupos'),
      where('membros', 'array-contains', user.uid)
    )

    const unsub = onSnapshot(q, (snapshot) => {
      const lista = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
      setGrupos(lista)

      const selecionadoAtual = grupoSelecionadoRef.current
      if (selecionadoAtual) {
        const atualizado = lista.find(g => g.id === selecionadoAtual.id)
        if (atualizado) setGrupoSelecionado(atualizado)
        else setGrupoSelecionado(null)
      }
    })

    return () => unsub()
  }, [user?.uid])

  // Criar novo Clã
  const handleCriarGrupo = async (e) => {
    e.preventDefault()
    if (!nomeGrupo.trim()) return

    setLoading(true)
    try {
      await addDoc(collection(db, 'grupos'), {
        nome: nomeGrupo.trim(),
        criadorUid: user.uid,
        membros: [user.uid],
        criadoEm: new Date().toISOString()
      })

      setNomeGrupo('')
      toast.showToast('Clã criado com sucesso!', 'success')
    } catch (err) {
      toast.showToast('Erro ao criar clã.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Apagar Clã
  const handleApagarGrupo = async (grupo) => {
    if (grupo.criadorUid !== user.uid) {
      return toast.showToast('Apenas o líder pode apagar o clã.', 'error')
    }

    if (!window.confirm(`Tem certeza que deseja apagar o clã "${grupo.nome}"?`)) return

    try {
      await deleteDoc(doc(db, 'grupos', grupo.id))
      setGrupoSelecionado(null)
      toast.showToast('Clã apagado com sucesso.', 'info')
    } catch (err) {
      toast.showToast('Erro ao apagar o clã.', 'error')
    }
  }

  // Adicionar Membro pelo UID (Clique direto da Lista)
  // M-5: só o criador (líder) do clã adiciona membros — as regras do
  // Firestore negam a escrita de qualquer outro membro.
  const handleAdicionarMembroPorUid = async (amigoUid) => {
    if (!grupoSelecionado) return
    if (grupoSelecionado.criadorUid !== user?.uid) {
      return toast.showToast('Só o líder do clã pode adicionar membros.', 'error')
    }

    try {
      if (grupoSelecionado.membros.includes(amigoUid)) {
        return toast.showToast('Usuário já faz parte deste clã!', 'error')
      }

      await updateDoc(doc(db, 'grupos', grupoSelecionado.id), {
        membros: arrayUnion(amigoUid)
      })

      toast.showToast('Amigo adicionado ao Clã!', 'success')
    } catch (err) {
      toast.showToast('Erro ao adicionar amigo.', 'error')
    }
  }

  // Adicionar Membro por Nickname
  const handleAdicionarMembroPorNick = async (e) => {
    e.preventDefault()
    if (!nickParaConvidar.trim() || !grupoSelecionado) return

    try {
      const usuarioEncontrado = await buscarUsuarioPorNick(nickParaConvidar.trim())
      if (!usuarioEncontrado) return toast.showToast('Usuário não encontrado!', 'error')

      await handleAdicionarMembroPorUid(usuarioEncontrado.id)
      setNickParaConvidar('')
    } catch (err) {
      toast.showToast('Erro ao buscar usuário.', 'error')
    }
  }

  // Sair do clã (membro comum): remove o PRÓPRIO uid de `membros`.
  // O líder NÃO pode sair por aqui — sem ele o clã ficaria sem
  // administrador (ninguém mais poderia gerenciar membros nem apagar
  // o clã pelo app). A transferência de liderança ainda não existe no
  // app, então o líder só sai apagando o clã. A regra do Firestore
  // permite que um membro remova só o próprio uid (ver firestore.rules).
  const handleSairDoCla = async (grupo) => {
    if (!grupo || !user?.uid) return
    if (grupo.criadorUid === user.uid) {
      return toast.showToast(
        'Você é o líder do clã. Para sair, transfira a liderança ou apague o clã.',
        'error'
      )
    }
    if (!window.confirm(`Sair do clã "${grupo.nome}"? Você deixará de ver o chat do clã.`)) return

    try {
      await updateDoc(doc(db, 'grupos', grupo.id), {
        membros: arrayRemove(user.uid)
      })
      setGrupoSelecionado(null)
      toast.showToast('Você saiu do clã.', 'info')
    } catch (err) {
      toast.showToast('Erro ao sair do clã.', 'error')
    }
  }

  // Remover Membro do Clã
  // M-5: só o criador (líder) do clã remove membros.
  const handleRemoverMembro = async (membroUid) => {
    if (!grupoSelecionado) return
    if (grupoSelecionado.criadorUid !== user?.uid) {
      return toast.showToast('Só o líder do clã pode remover membros.', 'error')
    }
    // O líder não pode remover a si mesmo: sem ele o clã ficaria sem
    // administrador (ninguém mais poderia gerenciar membros nem apagar
    // o clã pelo app). Para sair, o líder precisa antes apagar o clã.
    if (membroUid === user?.uid) {
      return toast.showToast('O líder não pode remover a si mesmo do clã.', 'error')
    }
    if (!window.confirm('Deseja remover este membro do clã?')) return

    try {
      await updateDoc(doc(db, 'grupos', grupoSelecionado.id), {
        membros: arrayRemove(membroUid)
      })
      toast.showToast('Membro removido do clã.', 'info')
    } catch (err) {
      toast.showToast('Erro ao remover membro.', 'error')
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
            {grupos.map((grupo) => {
              const souCriador = grupo.criadorUid === user?.uid
              const isSelected = grupoSelecionado?.id === grupo.id

              return (
                <div key={grupo.id} className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="font-bold text-white text-base flex items-center gap-2">
                        {grupo.nome}
                        {souCriador && (
                          <span className="bg-brand/20 text-brand text-[9px] px-2 py-0.5 rounded border border-brand/40 font-semibold">
                            Líder
                          </span>
                        )}
                      </h4>
                      <p className="text-xs text-gray-400">{grupo.membros?.length || 0} membros</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setGrupoSelecionado(isSelected ? null : grupo)}
                        className="bg-gray-800 text-gray-300 text-xs px-3 py-1.5 rounded-lg border border-gray-700 hover:text-white"
                      >
                        <i className="fa-solid fa-users-gear mr-1"></i>
                        {isSelected ? 'Ocultar' : 'Membros'}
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
                        Chat
                      </button>

                      {/* Botão de Apagar Grupo */}
                      {souCriador && (
                        <button
                          onClick={() => handleApagarGrupo(grupo)}
                          className="bg-red-500/10 text-red-400 border border-red-500/30 p-2 rounded-lg hover:bg-red-500/20 text-xs"
                          title="Apagar Clã"
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Painel de Gestão de Membros */}
                  {isSelected && (
                    <div className="pt-3 border-t border-gray-800 space-y-4">
                      
                      {/* Seleção Rápida da Lista de Amigos — só o líder adiciona (M-5) */}
                      {!souCriador && (
                        <p className="text-[11px] text-gray-500 italic">Só o líder do clã pode adicionar membros.</p>
                      )}
                      {souCriador && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-brand flex items-center gap-1">
                          <i className="fa-solid fa-user-plus"></i> Convidar Amigos Rápidos:
                        </p>
                        {meusAmigosDetalhe.length === 0 ? (
                          <p className="text-[11px] text-gray-500 italic">Você não tem amigos adicionados ainda.</p>
                        ) : (
                          <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-1">
                            {meusAmigosDetalhe.map((amigo) => {
                              const jáEhMembro = grupo.membros.includes(amigo.id)
                              return (
                                <div
                                  key={amigo.id}
                                  className="flex items-center justify-between bg-gray-900 p-2 rounded border border-gray-800"
                                >
                                  <div>
                                    <p className="text-xs font-semibold text-white">@{nomeExibicao(amigo)}</p>
                                  </div>
                                  {jáEhMembro ? (
                                    <span className="text-[10px] text-gray-500 italic">No Clã</span>
                                  ) : (
                                    <button
                                      onClick={() => handleAdicionarMembroPorUid(amigo.id)}
                                      className="bg-brand text-black font-bold px-2.5 py-1 rounded text-[11px] hover:opacity-90"
                                    >
                                      + Adicionar
                                    </button>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                      )}

                      {/* Busca Manual por Nickname — só o líder adiciona (M-5) */}
                      {souCriador && (
                      <form onSubmit={handleAdicionarMembroPorNick} className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Ou busque por nickname exato"
                          value={nickParaConvidar}
                          onChange={(e) => setNickParaConvidar(e.target.value)}
                          className="flex-1 bg-gray-900 border border-gray-700 px-3 py-1.5 rounded text-xs text-white focus:outline-none focus:border-brand"
                        />
                        <button
                          type="submit"
                          className="bg-gray-800 text-gray-300 border border-gray-700 font-bold px-3 py-1.5 rounded text-xs hover:text-white"
                        >
                          Buscar
                        </button>
                      </form>
                      )}

                      {/* Integrantes Atuais — o selo "Administrador"
                          deixa claro quem é o líder do clã (criadorUid);
                          a seção se chama "Gerenciar membros" só para o
                          admin, que é quem vê as ações de remover. */}
                      <div className="space-y-1">
                        <p className="text-[10px] text-gray-400 font-bold uppercase">
                          {souCriador ? 'Gerenciar membros:' : 'Membros do Clã:'}
                        </p>
                        {grupo.membros.map((membroUid) => {
                          const ehAdmin = membroUid === grupo.criadorUid
                          const amigo = meusAmigosDetalhe.find((a) => a.id === membroUid)
                          const rotulo = membroUid === user?.uid
                            ? 'Você'
                            : amigo
                              ? `@${nomeExibicao(amigo)}`
                              : `ID: ...${membroUid.slice(-6)}`
                          return (
                            <div
                              key={membroUid}
                              className="flex items-center justify-between bg-gray-900/60 px-3 py-1.5 rounded text-xs border border-gray-800"
                            >
                              <span className="text-gray-300 flex items-center gap-1.5">
                                {rotulo}
                                {ehAdmin && (
                                  <span className="bg-brand/20 text-brand text-[9px] px-1.5 py-0.5 rounded border border-brand/40 font-semibold">
                                    Administrador
                                  </span>
                                )}
                              </span>
                              {souCriador && membroUid !== user?.uid && (
                                <button
                                  onClick={() => handleRemoverMembro(membroUid)}
                                  className="text-red-400 hover:text-red-300 text-[11px]"
                                  title="Remover do Clã"
                                >
                                  <i className="fa-solid fa-user-minus"></i> Remover
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>

                      {/* Sair do clã: membro comum remove o próprio uid;
                          o líder é bloqueado com explicação (ver
                          handleSairDoCla) — ele precisa apagar o clã. */}
                      <button
                        onClick={() => handleSairDoCla(grupo)}
                        className="w-full bg-red-500/10 text-red-400 border border-red-500/30 font-bold text-xs px-3 py-2.5 rounded-lg hover:bg-red-500/20 flex items-center justify-center gap-1.5"
                      >
                        <i className="fa-solid fa-right-from-bracket"></i> Sair do clã
                      </button>

                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
