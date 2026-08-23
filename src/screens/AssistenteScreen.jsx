import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { db } from '../firebase' // Importe a instância do Firestore
import { doc, updateDoc } from 'firebase/firestore'
import { enviarMensagemChatIA } from '../utils/geminiService'

export default function AssistenteScreen({ onNavigate }) {
  const { firebaseUser, usuarioDados } = useAuth()
  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: 'ia',
      text: `Saudações, ${usuarioDados?.nome || 'Atleta'}! Sou o Mestre da IA. Me conte como é sua rotina e qual é seu foco atual para forjarmos seu plano perfeito!`
    }
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSend = async () => {
    if (!input.trim() || loading) return

    const userMsg = { id: Date.now(), sender: 'user', text: input }
    const historicoAtualizado = [...messages, userMsg]
    
    setMessages(historicoAtualizado)
    setInput('')
    setLoading(true)

    try {
      const { texto, novoPlano } = await enviarMensagemChatIA(historicoAtualizado, usuarioDados)

      const iaMsg = { id: Date.now() + 1, sender: 'ia', text: texto }
      
      if (novoPlano) {
        // 1. Salva no Firestore do Usuário
        if (firebaseUser?.uid) {
          const userRef = doc(db, 'users', firebaseUser.uid)
          await updateDoc(userRef, {
            treinoSemanal: novoPlano.treinoMensal,
            planoAlimentar: novoPlano.planoAlimentar
          })
        }

        // 2. Salva no LocalStorage como backup para carregamento instantâneo
        localStorage.setItem('treinoSemanal', JSON.stringify(novoPlano.treinoMensal))
        localStorage.setItem('planoAlimentar', JSON.stringify(novoPlano.planoAlimentar))

        iaMsg.text += '\n\n⚡ **Seu treino e plano alimentar foram atualizados! Acesse a aba Treino para conferir.**'
      }

      setMessages((prev) => [...prev, iaMsg])
    } catch (error) {
      console.error(error)
      setMessages((prev) => [
        ...prev,
        { id: Date.now(), sender: 'ia', text: 'Erro ao processar mensagem. Tente novamente.' }
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    // Seu JSX atual da tela AssistenteScreen...
    <div className="flex flex-col h-[calc(100vh-140px)]">
      {/* Lista de mensagens e campo de input aqui */}
    </div>
  )
}
