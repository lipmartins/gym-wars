import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Avatar from '../components/Avatar'
import { db } from '../firebase'
import { doc, getDoc, collection, query, where, onSnapshot, addDoc, updateDoc, arrayUnion, arrayRemove, deleteDoc } from 'firebase/firestore'
import { buscarUsuarioPorNick } from '../utils/firestoreHelpers'
import { calcularProgressoRPG } from '../utils/rpg'

export default function AmigosScreen({ onNavigate }) {
  const { usuarioDados, firebaseUser, addAmigoUid } = useAuth()
  const toast = useToast()
  const [nick, setNick] = useState('')
  const [amigosDetalhe, setAmigosDetalhe] = useState([])
  const [solicitacoes, setSolicitacoes] = useState([])
  const [loading, setLoading] = useState(false)

  const amigos = usuarioDados?.amigos || []

  // Carregar lista de amigos
  useEffect(() => {
    let mounted = true
    async function load() {
      const arr = []
      for (const uid of amigos) {
        const snap = await getDoc(doc(db, 'usuarios', uid))
        if (snap.exists()) arr.push({ id: snap.id, ...snap.data() })
      }
      if (mounted) setAmigosDetalhe(arr)
    }
    load()
    return () => {
      mounted = false
    }
  }, [amigos.join(',')])

  // Escutar solicitações de amizade pendentes em tempo real
  useEffect(() => {
    if (!firebaseUser?.uid) return

    const q = query(
      collection(db, 'solicitacoes_amizade'),
      where('paraUid', '==', firebaseUser.uid),
      where('status', '==', 'pendente')
    )

    const unsub = onSnapshot(q, (snapshot) => {
      const reqs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setSolicitacoes(reqs)
    })

    return () => unsub()
  }, [firebaseUser?.uid])

  // Enviar solicitação de amizade
  const handleAdd = async () => {
    if (!nick.trim()) return
    setLoading(true)
    try {
      const found = await buscarUsuarioPorNick(nick.trim())
      if (!found) return toast('Usuário não encontrado!', 'error')
      if (found.id === firebaseUser.uid) return toast('Você não pode adicionar a si mesmo!', 'error')
      if (amigos.includes(found.id)) return toast('Este usuário já é seu amigo!', 'error')

      // Criar pedido no Firestore
      await addDoc(collection(db, 'solicitacoes_amizade'), {
        deUid: firebaseUser.uid,
        deNome: usuarioDados?.nome || 'Atleta',
        deNick: usuarioDados?.nickname || nick.trim(),
        paraUid: found.id,
        status: 'pendente',
        criadoEm: new Date().toISOString()
      })

      setNick('')
      toast('Solicitação de amizade enviada!', 'success')
    } catch (e) {
      toast('Erro: ' + (e.message || ''), 'error')
    } finally {
      setLoading(false)
    }
  }

  // Aceitar solicitação
  const handleAceitar = async (solicitation) => {
    try {
      await updateDoc(doc(db, 'usuarios', firebaseUser.uid), {
        amigos: arrayUnion(solicitation.deUid)
      })
      await updateDoc(doc(db, 'usuarios', solicitation.deUid), {
        amigos: arrayUnion(firebaseUser.uid)
      })
      await deleteDoc(doc(db, 'solicitacoes_amizade', solicitation.id))
      toast('Amigo aceito!', 'success')
    } catch (e) {
      toast('Erro ao aceitar solicitação.', 'error')
    }
  }

  // Recusar solicitação
  const handleRecusar = async (id) => {
    try {
      await deleteDoc(doc(db, 'solicitacoes_amizade', id))
      toast('Solicitação recusada.', 'info')
    } catch (e) {
      toast('Erro ao recusar solicitação.', 'error')
    }
  }

  // Remover amigo
  const handleRemoverAmigo = async (amigoId) => {
    if (!window.confirm('Deseja remover este amigo da sua lista?')) return
    try {
      await updateDoc(doc(db, 'usuarios', firebaseUser.uid), {
        amigos: arrayRemove(amigoId)
      })
      await updateDoc(doc(db, 'usuarios', amigoId), {
        amigos: arrayRemove(firebaseUser.uid)
      })
      toast('Amigo removido.', 'info')
    } catch (e) {
      toast('Erro ao remover amigo.', 'error')
    }
  }

  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold text-brand">Amigos</h2>

      {/* Buscar Amigo por Nickname */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <label className="text-xs text-gray-400 block">Adicionar Amigo por Nickname</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={nick}
            onChange={(e) => setNick(e.target.value)}
            placeholder="Ex: carlos_12a"
            className="flex-1 bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
          />
          <button
            onClick={handleAdd}
            disabled={loading}
            className="bg-brand text-black font-bold px-4 py-2 rounded-lg text-xs disabled:opacity-50"
          >
            Adicionar
          </button>
        </div>
      </div>

      {/* Solicitações Pendentes */}
      {solicitacoes.length > 0 && (
        <div className="bg-cardBg p-4 rounded-xl border border-yellow-500/40 space-y-3">
          <h3 className="font-bold text-yellow-400 text-sm flex items-center gap-2">
            <i className="fa-solid fa-bell"></i> Convites Recebidos ({solicitacoes.length})
          </h3>
          <div className="space-y-2">
            {solicitacoes.map((sol) => (
              <div key={sol.id} className="flex items-center justify-between bg-gray-900 p-3 rounded-lg border border-gray-800">
                <div>
                  <p className="text-xs font-bold text-white">{sol.deNome}</p>
                  <p className="text-[10px] text-gray-400">@{sol.deNick}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAceitar(sol)}
                    className="bg-brand text-black font-bold px-3 py-1 rounded text-xs"
                  >
                    Aceitar
                  </button>
                  <button
                    onClick={() => handleRecusar(sol.id)}
                    className="bg-gray-800 text-red-400 border border-red-500/30 px-3 py-1 rounded text-xs"
                  >
                    Recusar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lista de Amigos */}
      <div className="space-y-2">
        <h3 className="font-bold text-gray-300 text-sm">Sua Lista de Amigos</h3>
        <div className="space-y-2">
          {amigosDetalhe.length === 0 ? (
            <p className="text-xs text-gray-500">Nenhum amigo adicionado.</p>
          ) : (
            amigosDetalhe.map((d) => (
              <div key={d.id} className="bg-cardBg p-3 rounded-xl border border-gray-800 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Avatar photoURL={d.photoURL} nome={d.nome} xp={d.xp} size="sm" />
                  <div>
                    <p className="text-xs font-bold text-white">{d.nome}</p>
                    <p className="text-[10px] text-gray-400">
                      @{d.nickname} · Lvl {calcularProgressoRPG(d.xp || 0).nivel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      onNavigate('chat', {
                        tipo: 'privado',
                        id: [firebaseUser.uid, d.id].sort().join('_'),
                        nome: d.nome
                      })
                    }
                    className="bg-brand/10 border border-brand text-brand px-3 py-1 rounded text-xs font-bold hover:bg-brand/20"
                  >
                    Chat
                  </button>
                  <button
                    onClick={() => handleRemoverAmigo(d.id)}
                    className="text-gray-500 hover:text-red-400 p-1 text-xs"
                    title="Remover amigo"
                  >
                    <i className="fa-solid fa-trash"></i>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
