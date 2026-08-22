import React, { useState } from 'react'
import { enviarMensagemChatIA } from '../utils/geminiService'

export function AssistenteIA({ usuario, onAtualizarPlano }) {
  const [mensagens, setMensagens] = useState([
    {
      sender: 'ia',
      text: `Saudações, ${usuario?.nome || 'Atleta'}! Sou o Mestre da IA. Me conte como está sua rotina de treinos, o que quer mudar ou como posso ajustar sua dieta hoje?`
    }
  ])
  const [input, setInput] = useState('')
  const [carregando, setCarregando] = useState(false)

  const handleSend = async () => {
    if (!input.trim() || carregando) return

    const novasMensagens = [...mensagens, { sender: 'user', text: input }]
    setMensagens(novasMensagens)
    setInput('')
    setCarregando(true)

    try {
      const resultado = await enviarMensagemChatIA(novasMensagens, usuario)
      
      setMensagens(prev => [...prev, { sender: 'ia', text: resultado.texto }])

      if (resultado.novoPlano) {
        // Salva o treino e a alimentação no estado global / localStorage
        onAtualizarPlano(resultado.novoPlano)
        setMensagens(prev => [
          ...prev, 
          { sender: 'ia', text: '⚡ Seu treino e plano alimentar foram atualizados com sucesso nas abas de Treino e Alimentação!' }
        ])
      }
    } catch (err) {
      setMensagens(prev => [
        ...prev, 
        { sender: 'ia', text: '⚠️ Tive um problema ao processar sua mensagem. Verifique sua conexão ou tente novamente.' }
      ])
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '80vh', padding: '16px' }}>
      <div style={{ flex: 1, overflowY: 'auto', marginBottom: '16px' }}>
        {mensagens.map((msg, idx) => (
          <div 
            key={idx} 
            style={{ 
              textAlign: msg.sender === 'user' ? 'right' : 'left',
              margin: '8px 0'
            }}
          >
            <div style={{
              display: 'inline-block',
              padding: '10px 14px',
              borderRadius: '12px',
              background: msg.sender === 'user' ? '#10B981' : '#1F2937',
              color: '#FFF',
              maxWidth: '80%'
            }}>
              {msg.text}
            </div>
          </div>
        ))}
        {carregando && <p style={{ color: '#aaa', fontStyle: 'italic' }}>Mestre da IA está digitando...</p>}
      </div>

      <div style={{ display: 'flex', gap: '8px' }}>
        <input 
          type="text" 
          value={input} 
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSend()}
          placeholder="Converse com a IA sobre seu treino e dieta..."
          style={{ flex: 1, padding: '12px', borderRadius: '8px', border: '1px solid #374151', background: '#111827', color: '#fff' }}
        />
        <button 
          onClick={handleSend}
          disabled={carregando}
          style={{ padding: '12px 20px', borderRadius: '8px', background: '#10B981', color: '#fff', border: 'none', fontWeight: 'bold', cursor: 'pointer' }}
        >
          Enviar
        </button>
      </div>
    </div>
  )
}
