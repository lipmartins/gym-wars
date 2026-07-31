import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Avatar from '../components/Avatar'
import { db } from '../firebase'
import { doc, getDoc } from 'firebase/firestore'
import { buscarUsuarioPorNick } from '../utils/firestoreHelpers'
import { calcularProgressoRPG } from '../utils/rpg'

export default function AmigosScreen({ onNavigate }) {
  const { usuarioDados, firebaseUser, addAmigoUid } = useAuth()
  const toast = useToast()
  const [nick, setNick] = useState('')
  const [amigosDetalhe, setAmigosDetalhe] = useState([])
  const [loading, setLoading] = useState(false)

  const amigos = usuarioDados?.amigos || []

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

  const handleAdd = async () => {
    if (!nick.trim()) return
    setLoading(true)
    try {
      const found = await buscarUsuarioPorNick(nick.trim())
      if (!found) return toast('Usuário não encontrado!', 'error')
      if (found.id === firebaseUser.uid) return toast('Você não pode adicionar a si mesmo!', 'error')
      await addAmigoUid(found.id)
      setNick('')
      toast('Amigo adicionado!')
    } catch (e) {
      toast('Erro: ' + (e.message || ''), 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold text-brand">Amigos</h2>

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
                <button
                  onClick={() => onNavigate('chat', { tipo: 'privado', id: [firebaseUser.uid, d.id].sort().join('_'), nome: d.nome })}
                  className="bg-brand/10 border border-brand text-brand px-3 py-1 rounded text-xs font-bold hover:bg-brand/20"
                >
                  Chat
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
