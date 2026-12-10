import React, { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { db } from '../firebase'
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, doc, setDoc, getDoc, deleteDoc, updateDoc, arrayUnion } from 'firebase/firestore'
import { nomeExibicao } from '../utils/firestoreHelpers'
import { criarNotificacao } from '../utils/notificacoes'

export default function ChatScreen({ context, onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const toast = useToast()
  const [mensagens, setMensagens] = useState([])
  const [texto, setTexto] = useState('')
  const boxRef = useRef(null)
  // Mapa uid -> timestamp de quando cada um apagou a conversa (só privado).
  // Mensagens anteriores a esse timestamp não são exibidas para quem apagou.
  const [apagadoEm, setApagadoEm] = useState(null)

  const { tipo, id, nome } = context || {}

  // Gera um ID consistente para o chat privado baseado nos dois UIDs em ordem alfabética
  const obterChatIdPrivado = (uid1, uid2) => {
    if (!uid1 || !uid2) return ''
    return [uid1, uid2].sort().join('_')
  }

  const chatIdFinal = tipo === 'grupo' ? id : obterChatIdPrivado(user?.uid, id)

  // 1. Carregar histórico de mensagens em tempo real
  useEffect(() => {
    if (!chatIdFinal || !tipo) return

    let collectionRef
    if (tipo === 'grupo') {
      collectionRef = collection(db, 'grupos', chatIdFinal, 'mensagens')
    } else {
      collectionRef = collection(db, 'chats_privados', chatIdFinal, 'mensagens')
    }

    const q = query(collectionRef, orderBy('createdAt', 'asc'))

    const unsub = onSnapshot(
      q,
      (snap) => {
        const arr = []
        snap.forEach((docSnap) => arr.push({ id: docSnap.id, ...docSnap.data() }))
        setMensagens(arr)
      },
      (err) => {
        console.error('Erro ao carregar mensagens do chat:', err)
        toast.showToast('Não foi possível carregar as mensagens.', 'error')
      }
    )

    return () => unsub()
  }, [chatIdFinal, tipo])

  // 1b. Escutar o documento pai do chat privado (só privado) para obter o
  // apagadoEm de forma reativa. Grupo não tem apagar conversa.
  useEffect(() => {
    if (tipo !== 'privado' || !chatIdFinal) {
      setApagadoEm(null)
      return
    }

    const unsub = onSnapshot(
      doc(db, 'chats_privados', chatIdFinal),
      (snap) => {
        setApagadoEm(snap.exists() ? (snap.data().apagadoEm || null) : null)
      },
      (err) => {
        console.error('Erro ao escutar chat privado:', err)
      }
    )

    return () => unsub()
  }, [chatIdFinal, tipo])

  // Rolar para o final quando novas mensagens chegarem
  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight
  }, [mensagens])

  // 2. Enviar Mensagem garantindo a criação do documento do chat privado
  const enviar = async () => {
    const t = texto.trim()
    if (!t || !chatIdFinal || !user?.uid) return
    setTexto('')

    try {
      if (tipo === 'privado') {
        // Garante que o documento principal do chat privado existe no Firestore
        const chatDocRef = doc(db, 'chats_privados', chatIdFinal)
        const chatSnap = await getDoc(chatDocRef)
        if (!chatSnap.exists()) {
          await setDoc(chatDocRef, {
            participantes: [user.uid, id]
          })
        } else if (Array.isArray(chatSnap.data().ocultoPor) && chatSnap.data().ocultoPor.length > 0) {
          // Uma mensagem nova faz a conversa voltar a aparecer para os dois
          await updateDoc(chatDocRef, { ocultoPor: [] })
        }
      }

      let collectionRef
      if (tipo === 'grupo') {
        collectionRef = collection(db, 'grupos', chatIdFinal, 'mensagens')
      } else {
        collectionRef = collection(db, 'chats_privados', chatIdFinal, 'mensagens')
      }

      const msgRef = await addDoc(collectionRef, {
        senderId: user.uid,
        user: nomeExibicao(usuarioDados),
        texto: t,
        createdAt: serverTimestamp(),
      })

      // 2b. Notificar quem recebeu a mensagem (dentro do app). Nunca pode
      // quebrar o envio: falha aqui não mostra erro nem restaura o texto.
      // A chaveUnica é única por mensagem (msg_<idDoDoc>), porque a regra
      // de update de notificação só permite mudar `lida` — reutilizar a
      // mesma chave para outra mensagem seria negado.
      try {
        await notificarDestinatarios(msgRef.id, t)
      } catch (err) {
        console.error('Erro ao criar notificação de mensagem:', err)
      }
    } catch (e) {
      console.error("Erro ao enviar mensagem:", e)
      toast.showToast('Erro ao enviar mensagem.', 'error')
      setTexto(t)
    }
  }

  // Cria a notificação de "nova mensagem" para quem recebeu:
  // - privado: só o outro participante (o uid é o `id` do contexto);
  // - grupo: todos os membros, menos quem enviou (chave única por
  //   destinatário: msg_<idDaMensagem>_<uidDoDestinatario>).
  const notificarDestinatarios = async (mensagemId, textoMensagem) => {
    if (!mensagemId || !user?.uid) return
    const textoCurto = textoMensagem.length > 80
      ? textoMensagem.slice(0, 80) + '…'
      : textoMensagem

    if (tipo === 'privado') {
      if (!id || id === user.uid) return
      await criarNotificacao(id, {
        tipo: 'mensagem',
        titulo: `Nova mensagem de @${nomeExibicao(usuarioDados)}`,
        texto: textoCurto,
        chaveUnica: `msg_${mensagemId}`,
        origemId: chatIdFinal,
        rota: 'chat',
        dados: { tipo: 'privado', id, nome },
      })
      return
    }

    if (tipo === 'grupo') {
      const grupoSnap = await getDoc(doc(db, 'grupos', chatIdFinal))
      if (!grupoSnap.exists()) return
      const dadosGrupo = grupoSnap.data() || {}
      const membros = Array.isArray(dadosGrupo.membros) ? dadosGrupo.membros : []
      const nomeGrupo = dadosGrupo.nome || nome || 'o clã'
      const destinatarios = membros.filter((uid) => uid && uid !== user.uid)
      if (destinatarios.length === 0) return
      await Promise.all(
        destinatarios.map((uidDestino) =>
          criarNotificacao(uidDestino, {
            tipo: 'mensagem',
            titulo: `Nova mensagem no grupo ${nomeGrupo}`,
            texto: textoCurto,
            chaveUnica: `msg_${mensagemId}_${uidDestino}`,
            origemId: chatIdFinal,
            rota: 'chat',
            dados: { tipo: 'grupo', id: chatIdFinal, nome: nomeGrupo },
          })
        )
      )
    }
  }

  const handleKey = (e) => {
    if (e.key === 'Enter') enviar()
  }

  // 3. Apagar uma mensagem própria (grupo ou privado)
  const apagarMensagem = async (mensagemId) => {
    if (!window.confirm('Deseja apagar esta mensagem?')) return
    if (!chatIdFinal || !tipo) return

    try {
      const mensagemRef = tipo === 'grupo'
        ? doc(db, 'grupos', chatIdFinal, 'mensagens', mensagemId)
        : doc(db, 'chats_privados', chatIdFinal, 'mensagens', mensagemId)
      await deleteDoc(mensagemRef)
      toast.showToast('Mensagem apagada.', 'success')
    } catch (e) {
      console.error('Erro ao apagar mensagem:', e)
      toast.showToast('Não foi possível apagar a mensagem.', 'error')
    }
  }

  // 3b. Apagar a conversa só para mim (chat privado): esconde a conversa
  // da minha lista; a outra pessoa continua vendo tudo. Uma mensagem nova
  // faz a conversa voltar a aparecer para os dois (ver enviar()).
  const apagarConversa = async () => {
    if (tipo !== 'privado') return
    if (!window.confirm('Apagar esta conversa só para você? A outra pessoa continuará vendo as mensagens.')) return
    if (!chatIdFinal || !user?.uid) return

    try {
      await updateDoc(doc(db, 'chats_privados', chatIdFinal), {
        [`apagadoEm.${user.uid}`]: serverTimestamp(),
        ocultoPor: arrayUnion(user.uid)
      })
      toast.showToast('Conversa apagada só para você.', 'success')
      onNavigate('amigos')
    } catch (e) {
      console.error('Erro ao apagar conversa:', e)
      toast.showToast('Não foi possível apagar a conversa.', 'error')
    }
  }

  // Mensagens a exibir: no chat privado, quem apagou a conversa só vê as
  // mensagens enviadas DEPOIS de apagar. Mensagem com createdAt nulo
  // (pendente, acabou de ser enviada) sempre aparece. Sem apagadoEm, tudo.
  const apagadoEmUid = tipo === 'privado' && user?.uid && apagadoEm ? apagadoEm[user.uid] : null
  const mensagensVisiveis = apagadoEmUid
    ? mensagens.filter((m) => {
        if (!m.createdAt) return true
        const ts = typeof m.createdAt.toMillis === 'function' ? m.createdAt.toMillis() : null
        return ts === null ? true : ts > apagadoEmUid.toMillis()
      })
    : mensagens

  return (
    <section className="space-y-4 flex flex-col h-[calc(100vh-160px)] fade-in">
      <div className="flex justify-between items-center border-b border-gray-800 pb-2">
        <button onClick={() => onNavigate(tipo === 'grupo' ? 'grupos' : 'amigos')} className="text-xs text-brand flex items-center gap-1 font-bold">
          <i className="fa-solid fa-arrow-left"></i> Voltar
        </button>
        <h2 className="text-base font-bold text-brand">{tipo === 'grupo' ? `Clã: ${nome}` : `Chat com ${nome}`}</h2>
        {tipo === 'privado' ? (
          <button
            onClick={apagarConversa}
            title="Apagar conversa só para mim"
            className="w-12 flex justify-end text-red-400/70 hover:text-red-400 text-sm"
          >
            <i className="fa-solid fa-trash"></i>
          </button>
        ) : (
          <span className="w-12"></span>
        )}
      </div>

      <div ref={boxRef} className="bg-cardBg p-4 rounded-xl border border-gray-800 flex-1 overflow-y-auto space-y-3">
        {mensagensVisiveis.length === 0 ? (
          <p className="text-xs text-gray-500 text-center mt-4">Nenhuma mensagem ainda. Diga olá!</p>
        ) : (
          mensagensVisiveis.map((m) => {
            const souEu = m.senderId === user?.uid
            return (
              <div key={m.id} className={`flex flex-col ${souEu ? 'items-end' : 'items-start'}`}>
                <span className="text-[9px] text-gray-500 mb-0.5">{m.user}</span>
                {m.tipo === 'checkin' && (
                  <span className="text-[9px] text-brand font-bold mb-0.5">🏋️ Check-in</span>
                )}
                <div
                  className={`p-2.5 rounded-xl text-xs max-w-[80%] break-words ${
                    souEu ? 'bg-brand text-black font-semibold' : 'bg-gray-800 text-white'
                  }`}
                >
                  {m.fotoURL && (
                    <img src={m.fotoURL} alt="Foto do check-in" className="rounded-lg max-h-48 w-full object-cover mb-1" />
                  )}
                  {m.texto}
                </div>
                {souEu && (
                  <button
                    onClick={() => apagarMensagem(m.id)}
                    title="Apagar mensagem"
                    className="text-[10px] text-gray-500 hover:text-red-400 mt-0.5"
                  >
                    <i className="fa-solid fa-trash"></i>
                  </button>
                )}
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
