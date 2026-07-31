import React, { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { db } from '../firebase'
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore'

export default function ChatScreen({ context, onNavigate }) {
  const { firebaseUser, usuarioDados } = useAuth()
  const toast = useToast()
  const [mensagens, setMensagens] = useState([])
  const [texto, setTexto] = useState('')
  const boxRef = useRef(null)

  const { tipo, id, nome } = context || {}

  useEffect(() => {
    if (!id || !tipo) return
    let collectionRef
    if (tipo === 'grupo') {
      collectionRef = collection(db, 'grupos', id, 'mensagens')
    } else {
      collectionRef = collection(db, 'chats_privados', id, 'mensagens')
    }
    const q = query(collectionRef, orderBy('createdAt', 'asc'))

    const unsub = onSnapshot(q, (snap) => {
      const arr = []
      snap.forEach((docSnap) => arr.push({ id: docSnap.id, ...docSnap.data() }))
      setMensagens(arr)
    })

    return () => unsub()
  }, [id, tipo])

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight
  }, [mensagens])

  const enviar = async () => {
    const t = texto.trim()
    if (!t) return
    setTexto('')

    let collectionRef
    if (tipo === 'grupo') {
      collectionRef = collection(db, 'grupos', id, 'mensagens')
    } else {
      collectionRef = collection(db, 'chats_privados', id, 'mensagens')
    }

    try {
      await addDoc(collectionRef, {
        senderId: firebaseUser.uid,
        user: usuarioDados.nome || 'Atleta',
        texto: t,
        createdAt: serverTimestamp(),
      })
    } catch (e) {
      toast('Erro ao enviar: ' + (e.message || ''), 'error')
      setTexto(t)
    }
  }

  const handleKey = (e) => {
    if (e.key === 'Enter') enviar()
  }

  return (
    <section className="space-y-4 flex flex-col h-[calc(100vh-160px)]">
      <div className="flex justify-between items-center border-b border-gray-800 pb-2">
        <button onClick={() => onNavigate(tipo === 'grupo' ? 'grupos' : 'amigos')} className="text-xs text-brand">
          <i className="fa-solid fa-arrow-left"></i> Voltar
        </button>
        <h2 className="text-base font-bold text-brand">{tipo === 'grupo' ? `Clã: ${nome}` : `Chat com ${nome}`}</h2>
        <span className="w-12"></span>
      </div>

      <div ref={boxRef} className="bg-cardBg p-4 rounded-xl border border-gray-800 flex-1 overflow-y-auto space-y-3">
        {mensagens.length === 0 ? (
          <p className="text-xs text-gray-500 text-center mt-4">Nenhuma mensagem ainda. Diga olá!</p>
        ) : (
          mensagens.map((m) => {
            const souEu = m.senderId === firebaseUser.uid
            return (
              <div key={m.id} className={`flex flex-col ${souEu ? 'items-end' : 'items-start'}`}>
                <span className="text-[9px] text-gray-500 mb-0.5">{m.user}</span>
                <div
                  className={`p-2.5 rounded-xl text-xs max-w-[80%] break-words ${
                    souEu ? 'bg-brand text-black font-semibold' : 'bg-gray-800 text-white'
                  }`}
                >
                  {m.texto}
                </div>
              </div>
            )
          })
        )}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Digite sua mensagem..."
          className="flex-1 bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
        />
        <button onClick={enviar} className="bg-brand text-black font-bold px-4 rounded-lg hover:opacity-90">
          <i className="fa-solid fa-paper-plane"></i>
        </button>
      </div>
    </section>
  )
}
