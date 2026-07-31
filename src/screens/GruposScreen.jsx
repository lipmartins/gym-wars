import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { db } from '../firebase'
import { doc, getDoc, setDoc, updateDoc, arrayUnion, collection } from 'firebase/firestore'

export default function GruposScreen({ onNavigate }) {
  const { usuarioDados, firebaseUser } = useAuth()
  const toast = useToast()
  const [gruposDetalhe, setGruposDetalhe] = useState([])
  const [criando, setCriando] = useState(false)
  const [nomeGrupo, setNomeGrupo] = useState('')

  const grupos = usuarioDados?.grupos || []

  useEffect(() => {
    let mounted = true
    async function load() {
      const arr = []
      for (const gId of grupos) {
        const snap = await getDoc(doc(db, 'grupos', gId))
        if (snap.exists()) arr.push({ id: snap.id, ...snap.data() })
      }
      if (mounted) setGruposDetalhe(arr)
    }
    load()
    return () => {
      mounted = false
    }
  }, [grupos.join(',')])

  const handleCriar = async () => {
    if (!nomeGrupo.trim()) return
    setCriando(true)
    try {
      const newRef = doc(collection(db, 'grupos'))
      await setDoc(newRef, {
        nome: nomeGrupo.trim(),
        criador: firebaseUser.uid,
        membros: [firebaseUser.uid],
      })
      await updateDoc(doc(db, 'usuarios', firebaseUser.uid), { grupos: arrayUnion(newRef.id) })
      setNomeGrupo('')
      toast('Clã criado com sucesso!')
    } catch (e) {
      toast('Erro ao criar clã: ' + (e.message || ''), 'error')
    } finally {
      setCriando(false)
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-brand">Clãs & Grupos</h2>
      </div>

      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-gray-300 text-sm">Criar novo Clã</h3>
        <div className="flex gap-2">
          <input
            type="text"
            value={nomeGrupo}
            onChange={(e) => setNomeGrupo(e.target.value)}
            placeholder="Nome do Clã"
            className="flex-1 bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
          />
          <button
            onClick={handleCriar}
            disabled={criando}
            className="bg-brand text-black font-bold px-4 py-2 rounded-lg text-xs disabled:opacity-50"
          >
            {criando ? 'Criando...' : '+ Criar'}
          </button>
        </div>
      </div>

      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-gray-300 text-sm">Seus Clãs</h3>
        <div className="space-y-3">
          {gruposDetalhe.length === 0 ? (
            <p className="text-xs text-gray-500">Você ainda não participa de nenhum clã.</p>
          ) : (
            gruposDetalhe.map((g) => (
              <div key={g.id} className="bg-gray-900 p-3 rounded-xl border border-gray-800 flex justify-between items-center">
                <div>
                  <p className="text-sm font-bold text-white">{g.nome}</p>
                  <p className="text-[10px] text-gray-400">{(g.membros || []).length} membros</p>
                </div>
                <button
                  onClick={() => onNavigate('chat', { tipo: 'grupo', id: g.id, nome: g.nome })}
                  className="bg-brand text-black font-bold px-3 py-1 rounded text-xs hover:opacity-90"
                >
                  Entrar no Chat
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
