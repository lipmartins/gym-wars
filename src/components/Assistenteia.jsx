import React, { useState } from 'react'
import { enviarMensagemChatIA } from '../utils/geminiService'
import { nomeExibicao } from '../utils/firestoreHelpers'

// Sem markdown cru na bolha: **negrito** vira <strong>, resto limpo.
function renderizarTextoIA(texto) {
  const limpo = String(texto || '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/`{1,3}([^`]*)`{1,3}/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  return limpo
    .split(/\*\*([^*]+)\*\*/)
    .map((parte, i) => (i % 2 === 1 ? <strong key={i}>{parte}</strong> : parte))
}

export default function AssistenteIA({ usuario, onAtualizarPlano }) {
  const [mensagens, setMensagens] = useState([
    {
      id: 1,
      sender: 'ia',
      text: `Saudações, ${nomeExibicao(usuario)}! Sou o Mestre da IA. Me conte como está sua rotina de treinos, o que quer mudar ou como posso ajustar sua dieta hoje?`
    }
  ])
  const [input, setInput] = useState('')
  const [carregando, setCarregando] = useState(false)

  const handleSend = async () => {
    if (!input.trim() || carregando) return

    const msgUsuario = { id: Date.now(), sender: 'user', text: input }
    const novasMensagens = [...mensagens, msgUsuario]
    
    setMensagens(novasMensagens)
    setInput('')
    setCarregando(true)

    try {
      // AL-10 (segurança, 10 dez 2026): throttle (5 s), limite diário
      // (20/dia), teto de histórico (10 msgs) e validação do novoPlano
      // são aplicados DENTRO de enviarMensagemChatIA (geminiService.js),
      // então valem para as duas telas de assistente. O novoPlano que
      // chega aqui já foi validado (tipo e estrutura) — plano inválido
      // vem como null e nada é aplicado.
      const resultado = await enviarMensagemChatIA(novasMensagens, usuario)
      
      setMensagens(prev => [...prev, { id: Date.now() + 1, sender: 'ia', text: resultado.texto }])

      if (resultado.novoPlano) {
        onAtualizarPlano?.(resultado.novoPlano)
        setMensagens(prev => [
          ...prev, 
          { id: Date.now() + 2, sender: 'ia', text: '⚡ Seu treino e plano alimentar foram atualizados com sucesso nas abas de Treino e Alimentação!' }
        ])
      }
    } catch (err) {
      setMensagens(prev => [
        ...prev, 
        { id: Date.now() + 3, sender: 'ia', text: '⚠️ Tive um problema ao processar sua mensagem. Verifique sua conexão ou tente novamente.' }
      ])
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="flex flex-col h-[78vh] p-3 fade-in">
      <div className="flex-1 overflow-y-auto space-y-3 mb-3 pr-1">
        {mensagens.map((msg) => (
          <div 
            key={msg.id} 
            className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div className={`max-w-[85%] p-3 rounded-2xl text-sm leading-relaxed ${
              msg.sender === 'user' 
                ? 'bg-brand text-black font-semibold rounded-tr-none' 
                : 'bg-cardBg border border-gray-800 text-gray-200 rounded-tl-none shadow-md'
            }`}>
              {msg.sender === 'ia' ? renderizarTextoIA(msg.text) : msg.text}
            </div>
          </div>
        ))}
        {carregando && (
          <div className="text-xs text-brand italic animate-pulse">
            Mestre da IA está a analisar o teu treino...
          </div>
        )}
      </div>

      <div className="flex gap-2 bg-cardBg p-2 rounded-xl border border-gray-800">
        <input 
          type="text" 
          value={input} 
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSend()}
          placeholder="Converse com a IA sobre seu treino e dieta..."
          className="flex-1 bg-gray-900 border border-gray-700 px-3 py-2 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
        />
        <button 
          onClick={handleSend}
          disabled={carregando}
          className="bg-brand text-black px-4 py-2 rounded-lg font-bold text-sm hover:opacity-90 disabled:opacity-50 transition-all shrink-0"
        >
          Enviar
        </button>
      </div>
    </div>
  )
}
