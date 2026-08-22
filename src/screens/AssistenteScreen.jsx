import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { enviarMensagemChatIA } from '../utils/geminiService'

export default function AssistenteScreen() {
  const { usuarioDados, atualizarUsuario } = useAuth()
  const toast = useToast()

  const [mensagens, setMensagens] = useState([
    {
      sender: 'ia',
      text: `Saudações, ${usuarioDados?.nome || 'Atleta'}! Sou o Mestre da IA. Me conte como é sua rotina, dores, alimentos que prefere e qual é seu foco atual para forjarmos seu plano perfeito!`
    }
  ])
  const [input, setInput] = useState('')
  const [carregando, setCarregando] = useState(false)

  const handleEnviar = async () => {
    if (!input.trim() || carregando) return

    const novasMensagens = [...mensagens, { sender: 'user', text: input }]
    setMensagens(novasMensagens)
    setInput('')
    setCarregando(true)

    try {
      const resultado = await enviarMensagemChatIA(novasMensagens, usuarioDados)

      // Adiciona a resposta de conversa da IA
      setMensagens(prev => [...prev, { sender: 'ia', text: resultado.texto }])

      // Se a IA gerou o plano final dentro da conversa
      if (resultado.novoPlano) {
        await atualizarUsuario({
          treinoMensal: resultado.novoPlano.treinoMensal,
          planoAlimentar: resultado.novoPlano.planoAlimentar,
        })

        toast('Treino e Dieta atualizados com sucesso!')
        setMensagens(prev => [
          ...prev,
          { 
            sender: 'ia', 
            text: '⚡ Seu treino e plano alimentar foram sincronizados! Acesse a aba Treino para conferir as atualizações.' 
          }
        ])
      }
    } catch (err) {
      toast('Erro na conversa: ' + err.message, 'error')
    } finally {
      setCarregando(false)
    }
  }

  return (
    <section className="flex flex-col h-[calc(100vh-140px)] space-y-4">
      {/* Cabeçalho */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 flex items-center gap-3">
        <div className="w-10 h-10 bg-brand/10 border border-brand rounded-full flex items-center justify-center text-brand text-lg">
          <i className="fa-solid fa-wand-magic-sparkles"></i>
        </div>
        <div>
          <h2 className="text-sm font-bold text-white">Mestre da IA</h2>
          <p className="text-xs text-gray-400">
            Objetivo: <span className="text-brand font-semibold">{usuarioDados?.objetivo || 'Geral'}</span>
          </p>
        </div>
      </div>

      {/* Caixa do Chat */}
      <div className="flex-1 bg-cardBg rounded-xl border border-gray-800 p-4 overflow-y-auto space-y-3">
        {mensagens.map((msg, index) => (
          <div
            key={index}
            className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] p-3 rounded-xl text-xs leading-relaxed ${
                msg.sender === 'user'
                  ? 'bg-brand text-black font-medium rounded-br-none'
                  : 'bg-gray-900 text-gray-200 border border-gray-800 rounded-bl-none'
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}
        {carregando && (
          <div className="flex justify-start">
            <div className="bg-gray-900 text-gray-400 p-3 rounded-xl text-xs border border-gray-800 flex items-center gap-2">
              <i className="fa-solid fa-spinner fa-spin text-brand"></i> O Mestre está pensando...
            </div>
          </div>
        )}
      </div>

      {/* Input de Mensagem */}
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleEnviar()}
          placeholder="Fale com o Mestre da IA..."
          className="flex-1 bg-cardBg border border-gray-800 rounded-lg px-4 py-3 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand"
        />
        <button
          onClick={handleEnviar}
          disabled={carregando}
          className="bg-brand text-black font-bold px-4 rounded-lg text-xs hover:bg-brand/90 transition-all disabled:opacity-50 cursor-pointer"
        >
          <i className="fa-solid fa-paper-plane"></i>
        </button>
      </div>
    </section>
  )
}
