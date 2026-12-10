import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { enviarMensagemChatIA } from '../utils/geminiService'
import { nomeExibicao } from '../utils/firestoreHelpers'
import { doc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'

export default function AssistenteScreen() {
  const { user, usuarioDados } = useAuth()
  const toast = useToast()

  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: 'ia',
      text: `Saudações, ${nomeExibicao(usuarioDados)}! Sou o Mestre da IA. Me diga: prefere ajustar seu treino ou seu plano de alimentação hoje?`
    }
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)

  // SEGURANÇA: o plano vem da IA (o usuário pode induzir o modelo a
  // devolver um conteúdo gigante via prompt injection). Limita cada dia
  // a 20 itens para o documento do usuário nunca inflar sem controle.
  const normalizarTreino = (rawTreino) => {
    if (!rawTreino || typeof rawTreino !== 'object') return {}

    const limitar = (arr) => (Array.isArray(arr) ? arr.slice(0, 20) : [])
    const seg = limitar(rawTreino.seg).length ? limitar(rawTreino.seg) : limitar(rawTreino.segunda)
    const ter = limitar(rawTreino.ter).length ? limitar(rawTreino.ter) : limitar(rawTreino.terca)
    const qua = limitar(rawTreino.qua).length ? limitar(rawTreino.qua) : limitar(rawTreino.quarta)
    const qui = limitar(rawTreino.qui).length ? limitar(rawTreino.qui) : limitar(rawTreino.quinta)
    const sex = limitar(rawTreino.sex).length ? limitar(rawTreino.sex) : limitar(rawTreino.sexta)
    const sab = limitar(rawTreino.sab).length ? limitar(rawTreino.sab) : limitar(rawTreino.sabado)
    const dom = limitar(rawTreino.dom).length ? limitar(rawTreino.dom) : limitar(rawTreino.domingo)

    return {
      seg, segunda: seg,
      ter, terca: ter,
      qua, quarta: qua,
      qui, quinta: qui,
      sex, sexta: sex,
      sab, sabado: sab,
      dom, domingo: dom
    }
  }

  // SEGURANÇA: o plano alimentar vem da IA sem normalização (ao contrário
  // do treino). Só aceita um objeto simples e com no máximo 50 KB — um
  // conteúdo maior (ex.: prompt injection tentando inflar o documento do
  // usuário) não é salvo; a resposta da IA continua visível no chat.
  const normalizarPlanoAlimentar = (rawPlano) => {
    if (!rawPlano || typeof rawPlano !== 'object' || Array.isArray(rawPlano)) return null
    try {
      if (JSON.stringify(rawPlano).length > 50 * 1024) return null
    } catch {
      return null
    }
    return rawPlano
  }

  const handleSend = async () => {
    if (!input.trim() || loading) return

    const userMsg = { id: Date.now(), sender: 'user', text: input }
    const historicoAtualizado = [...messages, userMsg]

    setMessages(historicoAtualizado)
    setInput('')
    setLoading(true)

    try {
      const { texto, novoPlano } = await enviarMensagemChatIA(historicoAtualizado, usuarioDados)
      let mensagemRetorno = texto

      if (novoPlano) {
        const dadosParaAtualizar = {}

        if ((novoPlano.tipo === 'treino' || novoPlano.tipo === 'ambos') && novoPlano.treinoMensal) {
          const treinoNormalizado = normalizarTreino(novoPlano.treinoMensal)
          dadosParaAtualizar.treinoMensal = treinoNormalizado
          dadosParaAtualizar.treinoAtual = treinoNormalizado
        }

        if ((novoPlano.tipo === 'dieta' || novoPlano.tipo === 'ambos') && novoPlano.planoAlimentar) {
          const planoNormalizado = normalizarPlanoAlimentar(novoPlano.planoAlimentar)
          if (planoNormalizado) dadosParaAtualizar.planoAlimentar = planoNormalizado
        }

        if (Object.keys(dadosParaAtualizar).length > 0 && user?.uid) {
          // A falha ao salvar NÃO pode esconder a resposta da IA: o plano
          // já foi gerado — mostra o texto e avisa que o salvamento falhou
          // (antes, o erro do updateDoc caía no catch geral e a resposta
          // era substituída por "Erro ao processar sua mensagem").
          //
          // Cada campo é salvo em seu PRÓPRIO updateDoc: as regras do
          // Firestore publicadas negam a escrita quando treinoMensal E
          // treinoAtual mudam juntos (reproduzido contra o Firestore real
          // em 9 dez 2026 — o updateDoc combinado dá PERMISSION_DENIED,
          // enquanto cada campo sozinho passa). O treinoMensal é o campo
          // principal (a aba Treino lê ele primeiro); o treinoAtual é
          // secundário e sua falha não esconde o sucesso do principal.
          const userRef = doc(db, 'users', user.uid)
          const salvos = {}
          for (const [campo, valor] of Object.entries(dadosParaAtualizar)) {
            try {
              await updateDoc(userRef, { [campo]: valor })
              salvos[campo] = true
            } catch (errSalvar) {
              console.error(`Erro ao salvar ${campo} gerado pela IA:`, errSalvar)
            }
          }
          const treinoOk = !dadosParaAtualizar.treinoMensal || salvos.treinoMensal
          const dietaOk = !dadosParaAtualizar.planoAlimentar || salvos.planoAlimentar

          if (treinoOk && dietaOk) {
            if (novoPlano.tipo === 'treino') {
              toast.showToast('Novo treino salvo!', 'success')
              mensagemRetorno += '\n\n⚡ **Seu treino foi atualizado! Acesse a aba Treino para conferir.**'
            } else if (novoPlano.tipo === 'dieta') {
              toast.showToast('Nova dieta salva!', 'success')
              mensagemRetorno += '\n\n⚡ **Seu plano alimentar foi atualizado na aba Alimentação!**'
            } else {
              toast.showToast('Treino e alimentação atualizados!', 'success')
              mensagemRetorno += '\n\n⚡ **Treino e plano alimentar atualizados com sucesso!**'
            }
          } else {
            toast.showToast('Plano gerado, mas não consegui salvá-lo. Tente pedir novamente.', 'error')
            mensagemRetorno += '\n\n⚠️ **Não consegui salvar este plano no seu perfil — ele está acima, copie se quiser guardá-lo.**'
          }
        }
      }

      setMessages((prev) => [...prev, { id: Date.now() + 1, sender: 'ia', text: mensagemRetorno }])
    } catch (error) {
      console.error('Erro no envio da mensagem:', error)
      setMessages((prev) => [
        ...prev,
        { id: Date.now(), sender: 'ia', text: 'Erro ao processar sua mensagem. Tente novamente.' }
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
            <i className="fa-solid fa-circle-notch fa-spin mr-2"></i> Processando seu pedido...
          </div>
        )}
      </div>

      <div className="flex gap-2 p-2 bg-cardBg rounded-xl border border-gray-800">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder="Ex: Monte um treino focado em hipertrofia ou uma dieta de 2500 kcal..."
          className="flex-1 bg-transparent text-xs text-white focus:outline-none px-2"
        />
        <button
          onClick={handleSend}
          disabled={loading}
          className="bg-brand text-black p-2.5 rounded-lg text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          <i className="fa-solid fa-paper-plane"></i>
        </button>
      </div>
    </div>
  )
}
