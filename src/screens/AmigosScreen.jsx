import React, { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { db } from '../firebase'
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  doc, 
  getDoc, 
  updateDoc, 
  arrayUnion, 
  arrayRemove, 
  deleteDoc, 
  addDoc,
  getDocs
} from 'firebase/firestore'

export default function AmigosScreen({ onNavigate }) {
  const { firebaseUser, usuarioDados } = useAuth()
  const toast = useToast()

  const [abaAtiva, setAbaAtiva] = useState('amigos') // 'amigos' ou 'chats'
  const [nickBusca, setNickBusca] = useState('')
  const [loading, setLoading] = useState(false)
  
  const [amigosDetalhes, setAmigosDetalhes] = useState([])
  const [solicitacoes, setSolicitacoes] = useState([])
  const [todosUsuarios, setTodosUsuarios] = useState([]) // Lista geral para busca instantânea

  const meusAmigosUids = usuarioDados?.amigos || []

  // 1. Carregar todos os usuários do aplicativo para busca em tempo real estilo Instagram
  useEffect(() => {
    async function carregarTodosUsuarios() {
      try {
        const querySnapshot = await getDocs(collection(db, 'usuarios'))
        const lista = []
        querySnapshot.forEach((docSnap) => {
          if (docSnap.id !== firebaseUser?.uid) {
            lista.push({ id: docSnap.id, ...docSnap.data() })
          }
        })
        setTodosUsuarios(lista)
      } catch (err) {
        console.error("Erro ao carregar usuários:", err)
      }
    }
    if (firebaseUser?.uid) {
      carregarTodosUsuarios()
    }
  }, [firebaseUser?.uid])

  // 2. Carregar Detalhes dos Amigos
  useEffect(() => {
    let mounted = true
    async function loadAmigos() {
      if (!meusAmigosUids.length) {
        if (mounted) setAmigosDetalhes([])
        return
      }

      try {
        const promises = meusAmigosUids.map((uid) => getDoc(doc(db, 'usuarios', uid)))
        const snapshots = await Promise.all(promises)
        const lista = snapshots
          .filter((snap) => snap.exists())
          .map((snap) => ({ id: snap.id, ...snap.data() }))

        if (mounted) setAmigosDetalhes(lista)
      } catch (err) {
        console.error("Erro ao carregar amigos:", err)
      }
    }

    loadAmigos()
    return () => { mounted = false }
  }, [JSON.stringify(meusAmigosUids)])

  // 3. Carregar Solicitações de Amizade Recebidas
  useEffect(() => {
    if (!firebaseUser?.uid) return

    const q = query(
      collection(db, 'solicitacoes_amizade'),
      where('paraUid', '==', firebaseUser.uid),
      where('status', '==', 'pendente')
    )

    const unsub = onSnapshot(q, async (snapshot) => {
      const solics = []
      for (const docSnap of snapshot.docs) {
        const data = docSnap.data()
        const deUserSnap = await getDoc(doc(db, 'usuarios', data.deUid))
        if (deUserSnap.exists()) {
          solics.push({
            id: docSnap.id,
            ...data,
            remetente: { id: deUserSnap.id, ...deUserSnap.data() }
          })
        }
      }
      setSolicitacoes(solics)
    })

    return () => unsub()
  }, [firebaseUser?.uid])

  // 4. Enviar Solicitação de Amizade
  const handleEnviarSolicitacaoPorAlvo = async (alvoId) => {
    setLoading(true)
    try {
      if (meusAmigosUids.includes(alvoId)) {
        toast('Este usuário já é seu amigo!', 'info')
        return
      }

      await addDoc(collection(db, 'solicitacoes_amizade'), {
        deUid: firebaseUser.uid,
        paraUid: alvoId,
        status: 'pendente',
        criadoEm: new Date().toISOString()
      })

      toast('Solicitação enviada!', 'success')
    } catch (err) {
      toast('Erro ao enviar solicitação.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // 5. Aceitar Solicitação
  const handleAceitarSolicitacao = async (solic) => {
    try {
      await updateDoc(doc(db, 'usuarios', firebaseUser.uid), {
        amigos: arrayUnion(solic.deUid)
      })
      await updateDoc(doc(db, 'usuarios', solic.deUid), {
        amigos: arrayUnion(firebaseUser.uid)
      })

      await deleteDoc(doc(db, 'solicitacoes_amizade', solic.id))
      toast('Amizade aceita!', 'success')
    } catch (err) {
      toast('Erro ao aceitar amizade.', 'error')
    }
  }

  // 6. Recusar Solicitação
  const handleRecusarSolicitacao = async (solicId) => {
    try {
      await deleteDoc(doc(db, 'solicitacoes_amizade', solicId))
      toast('Solicitação recusada.', 'info')
    } catch (err) {
      toast('Erro ao recusar solicitação.', 'error')
    }
  }

  // 7. Excluir Amigo
  const handleExcluirAmigo = async (amigoUid, amigoNome) => {
    if (!window.confirm(`Deseja desfazer a amizade com ${amigoNome}?`)) return

    try {
      await updateDoc(doc(db, 'usuarios', firebaseUser.uid), {
        amigos: arrayRemove(amigoUid)
      })
      await updateDoc(doc(db, 'usuarios', amigoUid), {
        amigos: arrayRemove(firebaseUser.uid)
      })
      toast('Amigo removido.', 'info')
    } catch (err) {
      toast('Erro ao remover amigo.', 'error')
    }
  }

  // 8. Abrir/Iniciar Chat com Amigo
  const handleAbrirChatComAmigo = (amigo) => {
    onNavigate('chat', {
      tipo: 'privado',
      id: amigo.id,
      nome: amigo.nome || amigo.nickname
    })
  }

  // Filtragem em tempo real dos usuários conforme digita (estilo Instagram)
  const usuariosFiltrados = nickBusca.trim() === '' ? [] : todosUsuarios.filter(u => {
    const termo = nickBusca.toLowerCase()
    const nick = (u.nickname || '').toLowerCase()
    const nome = (u.nome || '').toLowerCase()
    return nick.includes(termo) || nome.includes(termo)
  })

  return (
    <section className="space-y-4">
      {/* Seletor de Abas (Amigos x Mensagens) */}
      <div className="flex bg-cardBg p-1 rounded-xl border border-gray-800">
        <button
          onClick={() => setAbaAtiva('amigos')}
          className={`flex-1 py-2.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ${
            abaAtiva === 'amigos'
              ? 'bg-brand text-black shadow-lg'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-user-group"></i> Amigos
          {solicitacoes.length > 0 && (
            <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.2 rounded-full">
              {solicitacoes.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setAbaAtiva('chats')}
          className={`flex-1 py-2.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ${
            abaAtiva === 'chats'
              ? 'bg-brand text-black shadow-lg'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-comments"></i> Mensagens
        </button>
      </div>

      {/* ================= ABA DE AMIGOS ================= */}
      {abaAtiva === 'amigos' && (
        <div className="space-y-4">
          {/* Adicionar Amigo por Pesquisa em Tempo Real */}
          <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
            <h3 className="font-bold text-white text-xs">Pesquisar e Adicionar Usuários</h3>
            <div className="relative">
              <input
                type="text"
                placeholder="Pesquisar por nome ou @nickname..."
                value={nickBusca}
                onChange={(e) => setNickBusca(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 p-2.5 pl-8 rounded-lg text-xs text-white focus:outline-none focus:border-brand"
              />
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-3 text-gray-500 text-xs"></i>
            </div>

            {/* Lista suspensa de resultados em tempo real */}
            {nickBusca.trim() !== '' && (
              <div className="space-y-2 mt-2 max-h-48 overflow-y-auto">
                {usuariosFiltrados.length === 0 ? (
                  <p className="text-xs text-gray-500 italic text-center py-2">Nenhum usuário encontrado.</p>
                ) : (
                  usuariosFiltrados.map((u) => {
                    const jaEhAmigo = meusAmigosUids.includes(u.id)
                    return (
                      <div key={u.id} className="flex items-center justify-between bg-gray-900/80 p-2.5 rounded-lg border border-gray-800">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 bg-gray-800 rounded-full flex items-center justify-center font-bold text-brand text-[10px]">
                            {(u.nome || u.nickname || 'U')[0].toUpperCase()}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-white">{u.nome || u.nickname}</p>
                            <p className="text-[10px] text-gray-400">@{u.nickname} · Lvl {u.nivel || 1}</p>
                          </div>
                        </div>

                        <button
                          onClick={() => handleEnviarSolicitacaoPorAlvo(u.id)}
                          disabled={jaEhAmigo || loading}
                          className={`text-[11px] font-bold px-3 py-1 rounded-lg ${
                            jaEhAmigo 
                              ? 'bg-gray-800 text-gray-500 cursor-not-allowed' 
                              : 'bg-brand text-black hover:opacity-90'
                          }`}
                        >
                          {jaEhAmigo ? 'Amigo' : 'Adicionar'}
                        </button>
                      </div>
                    )
                  })
                )}
              </div>
            )}
          </div>

          {/* Solicitações de Amizade Pendentes */}
          {solicitacoes.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-bold text-brand text-xs flex items-center gap-1">
                <i className="fa-solid fa-clock"></i> Solicitações Pendentes:
              </h3>
              <div className="space-y-2">
                {solicitacoes.map((solic) => (
                  <div
                    key={solic.id}
                    className="flex items-center justify-between bg-cardBg p-3 rounded-xl border border-gray-800"
                  >
                    <div>
                      <p className="text-xs font-bold text-white">
                        {solic.remetente.nome || solic.remetente.nickname}
                      </p>
                      <p className="text-[10px] text-gray-400">@{solic.remetente.nickname}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleAceitarSolicitacao(solic)}
                        className="bg-brand text-black font-bold text-[11px] px-3 py-1 rounded-lg"
                      >
                        Aceitar
                      </button>
                      <button
                        onClick={() => handleRecusarSolicitacao(solic.id)}
                        className="bg-gray-800 text-gray-400 font-bold text-[11px] px-2.5 py-1 rounded-lg border border-gray-700 hover:text-white"
                      >
                        Recusar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Lista de Amigos Adicionados */}
          <div className="space-y-2">
            <h3 className="font-bold text-gray-300 text-xs">Sua Lista de Amigos</h3>
            {amigosDetalhes.length === 0 ? (
              <p className="text-xs text-gray-500 italic">Você ainda não possui amigos adicionados.</p>
            ) : (
              <div className="space-y-2">
                {amigosDetalhes.map((amigo) => (
                  <div
                    key={amigo.id}
                    className="flex items-center justify-between bg-cardBg p-3 rounded-xl border border-gray-800"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-gray-800 rounded-full flex items-center justify-center font-bold text-brand border border-gray-700">
                        {(amigo.nome || amigo.nickname || 'U')[0].toUpperCase()}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white">
                          {amigo.nome || amigo.nickname}
                        </p>
                        <p className="text-[10px] text-gray-400">
                          @{amigo.nickname} · Lvl {amigo.nivel || 1}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleAbrirChatComAmigo(amigo)}
                        className="bg-brand/20 text-brand border border-brand/40 font-bold text-xs px-3 py-1.5 rounded-lg hover:bg-brand/30 flex items-center gap-1"
                      >
                        <i className="fa-solid fa-comment"></i> Chat
                      </button>

                      <button
                        onClick={() => handleExcluirAmigo(amigo.id, amigo.nome || amigo.nickname)}
                        className="bg-red-500/10 text-red-400 border border-red-500/20 p-2 rounded-lg hover:bg-red-500/20 text-xs"
                        title="Desfazer Amizade"
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= ABA DE MENSAGENS ================= */}
      {abaAtiva === 'chats' && (
        <div className="space-y-3">
          <h3 className="font-bold text-gray-300 text-xs">Suas Conversas Ativas</h3>
          {amigosDetalhes.length === 0 ? (
            <p className="text-xs text-gray-500 italic">Adicione amigos na aba ao lado para iniciar conversas.</p>
          ) : (
            <div className="space-y-2">
              {amigosDetalhes.map((amigo) => (
                <div
                  key={amigo.id}
                  onClick={() => handleAbrirChatComAmigo(amigo)}
                  className="flex items-center justify-between bg-cardBg p-3 rounded-xl border border-gray-800 hover:border-brand/40 cursor-pointer transition-all"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gray-800 rounded-full flex items-center justify-center font-bold text-brand border border-gray-700">
                      {(amigo.nome || amigo.nickname || 'U')[0].toUpperCase()}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">
                        {amigo.nome || amigo.nickname}
                      </p>
                      <p className="text-[10px] text-gray-400">
                        Clique para abrir a conversa
                      </p>
                    </div>
                  </div>
                  <i className="fa-solid fa-chevron-right text-xs text-gray-500"></i>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
