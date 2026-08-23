import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { enviarMensagemChatIA } from '../utils/geminiService'

export default function AssistenteScreen({ onNavigate }) {
  const { usuarioDados, atualizarUsuario } = useAuth()
  const toast = useToast()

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
        // Mapeia exatamente as propriedades esperadas pelo TreinoScreen
        const dadosParaAtualizar = {}

        if (novoPlano.treinoMensal) {
          dadosParaAtualizar.treinoMensal = novoPlano.treinoMensal
        }

        if (novoPlano.planoAlimentar) {
          dadosParaAtualizar.planoAlimentar = novoPlano.planoAlimentar
        }

        // Salva diretamente no Firestore usando o hook Auth do app
        await atualizarUsuario(dadosParaAtualizar)
        
        toast('Treino e dieta atualizados com sucesso!')
        iaMsg.text += '\n\n⚡ **Seu treino e plano alimentar foram sincronizados! Acesse a aba Treino para conferir.**'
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
    <div className="flex flex-col h-[calc(100vh-140px)]">
      <div className="flex-1 overflow-y-auto space-y-3 p-2">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`p-3 rounded-xl text-xs max-w-[85%] ${
              m.sender === 'user'
                ? 'bg-brand text-black ml-auto rounded-tr-none font-medium'
                : 'bg-cardBg text-gray-200 border border-gray-800 mr-auto rounded-tl-none whitespace-pre-line'
            }`}
          >
            {m.text}
          </div>
        ))}
        {loading && (
          <div className="bg-cardBg text-gray-400 p-3 rounded-xl text-xs border border-gray-800 w-fit animate-pulse">
            <i className="fa-solid fa-circle-notch fa-spin mr-2"></i> Forjando seu plano...
          </div>
        )}
      </div>

      <div className="flex gap-2 p-2 bg-cardBg rounded-xl border border-gray-800">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder="Fale com o Mestre da IA..."
          className="flex-1 bg-transparent text-xs text-white focus:outline-none px-2"
        />
        <button
          onClick={handleSend}
          disabled={loading}
          className="bg-brand text-black p-2.5 rounded-lg text-xs font-bold hover:opacity-90 disabled:opacity-50"
        >
          <i className="fa-solid fa-paper-plane"></i>
        </button>
      </div>
    </div>
  )
}
