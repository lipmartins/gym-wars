import React, { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { db } from '../firebase'
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, doc, setDoc, getDoc, getDocs, deleteDoc, updateDoc, arrayUnion, arrayRemove, limit, startAfter, writeBatch } from 'firebase/firestore'
import { buscarUsuariosPorListaIds, nomeExibicao } from '../utils/firestoreHelpers'
import { assinarNotificacoes, criarNotificacao, marcarNotificacaoComoLida } from '../utils/notificacoes'
import { corNickname, emotesComprados, ehEmoteValido } from '../utils/loja'
import { ehFotoSegura, prepararFotoParaChat } from '../utils/photoStorage'
import EstadoVazio from '../components/EstadoVazio'
import { ArrowLeft, Camera, Image, LoaderCircle, Send, Smile, Trash2 } from 'lucide-react'

// Hora da mensagem: HH:mm se for hoje, dd/MM HH:mm se for outro dia.
function formatarHoraMensagem(createdAt) {
  if (!createdAt) return ''
  let data = null
  if (typeof createdAt.toDate === 'function') data = createdAt.toDate()
  else if (typeof createdAt.seconds === 'number') data = new Date(createdAt.seconds * 1000)
  else if (typeof createdAt === 'string' || typeof createdAt === 'number') data = new Date(createdAt)
  if (!data || Number.isNaN(data.getTime())) return ''
  const hoje = new Date()
  const mesmoDia = data.getDate() === hoje.getDate()
    && data.getMonth() === hoje.getMonth()
    && data.getFullYear() === hoje.getFullYear()
  const hora = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return mesmoDia ? hora : `${data.toLocaleDateString('pt-BR')} ${hora}`
}

export default function ChatScreen({ context, onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const toast = useToast()
  const [mensagens, setMensagens] = useState([])
  // Páginas mais antigas carregadas sob demanda ("Carregar mensagens
  // mais antigas"): o listener ao vivo traz só as 50 mais recentes.
  const [mensagensAntigas, setMensagensAntigas] = useState([])
  const [carregandoAntigas, setCarregandoAntigas] = useState(false)
  const [temMaisAntigas, setTemMaisAntigas] = useState(true)
  const [texto, setTexto] = useState('')
  const boxRef = useRef(null)
  // Estado de carregamento do histórico: true até o primeiro snapshot
  // (ou erro) — sem ele, a tela mostra "Nenhuma mensagem ainda" enquanto
  // o histórico ainda está chegando (falso estado vazio).
  const [carregando, setCarregando] = useState(true)
  const [erroCarregar, setErroCarregar] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  // "Enviando": trava o botão de enviar contra duplo envio.
  const [enviando, setEnviando] = useState(false)
  const textareaRef = useRef(null)
  const fotoInputRef = useRef(null)
  const cameraInputRef = useRef(null)
  // Mapa uid -> timestamp de quando cada um apagou a conversa (só privado).
  // Mensagens anteriores a esse timestamp não são exibidas para quem apagou.
  const [apagadoEm, setApagadoEm] = useState(null)
  // Cor de nickname de quem enviou cada mensagem (uid -> cor hex ou null).
  // Carregada sob demanda para os remetentes do histórico.
  const [coresNick, setCoresNick] = useState({})
  const coresCarregadasRef = useRef(new Set())
  // Dados do clã no chat de grupo (para saber se eu sou o admin):
  // só o admin vê o botão "Apagar conversa", que apaga TODAS as
  // mensagens do chat do clã (ver apagarConversaGrupo). Derivado abaixo
  // em souAdminGrupo — sem setState síncrono no efeito (o lint
  // react-hooks/set-state-in-effect barra isso).
  const [dadosGrupo, setDadosGrupo] = useState(null)
  const [mostrarEmotes, setMostrarEmotes] = useState(false)
  const meusEmotes = emotesComprados(usuarioDados)

  const { tipo, id, nome } = context || {}

  // Nome do título: notificações antigas abriam o chat sem o nickname
  // do remetente (título "Chat com Conversa"). Sem nome válido no
  // contexto, busca o perfil do outro participante.
  const [nomeResolvido, setNomeResolvido] = useState(null)
  useEffect(() => {
    setNomeResolvido(null)
    if (tipo !== 'privado' || !id || (nome && nome !== 'Conversa')) return undefined
    let ativo = true
    getDoc(doc(db, 'users', id))
      .then((snap) => {
        if (ativo && snap.exists()) setNomeResolvido(nomeExibicao(snap.data()))
      })
      .catch((err) => console.error('Erro ao buscar nome do chat:', err))
    return () => { ativo = false }
  }, [tipo, id, nome])
  const nomeExibido = nome && nome !== 'Conversa' ? nome : (nomeResolvido || 'Atleta')

  // Gera um ID consistente para o chat privado baseado nos dois UIDs em ordem alfabética
  const obterChatIdPrivado = (uid1, uid2) => {
    if (!uid1 || !uid2) return ''
    return [uid1, uid2].sort().join('_')
  }

  const chatIdFinal = tipo === 'grupo' ? id : obterChatIdPrivado(user?.uid, id)

  // 1. Carregar histórico de mensagens em tempo real
  // Limite de 50 mensagens (as mais recentes): carregar o histórico
  // inteiro sem limite pesava a abertura do chat. A query vem em ordem
  // decrescente e é invertida na exibição (mais antiga no topo).
  useEffect(() => {
    if (!chatIdFinal || !tipo) return

    let collectionRef
    if (tipo === 'grupo') {
      collectionRef = collection(db, 'grupos', chatIdFinal, 'mensagens')
    } else {
      collectionRef = collection(db, 'chats_privados', chatIdFinal, 'mensagens')
    }

    setCarregando(true)
    setErroCarregar(false)
    setMensagensAntigas([])
    setTemMaisAntigas(true)
    const q = query(collectionRef, orderBy('createdAt', 'desc'), limit(50))

    const unsub = onSnapshot(
      q,
      (snap) => {
        const arr = []
        snap.forEach((docSnap) => arr.push({ id: docSnap.id, ...docSnap.data() }))
        // Inverte: a query traz da mais recente para a mais antiga.
        setMensagens(arr.reverse())
        setCarregando(false)
      },
      (err) => {
        console.error('Erro ao carregar mensagens do chat:', err)
        setCarregando(false)
        setErroCarregar(true)
        toast.showToast('Não foi possível carregar as mensagens.', 'error')
      }
    )

    return () => unsub()
  }, [chatIdFinal, tipo, tentativa])

  // 1b. Escutar o documento pai do chat privado (só privado) para obter o
  // apagadoEm de forma reativa. O "apagar só para mim" (apagadoEm) é
  // exclusivo do privado: no grupo, apagar a conversa é apagar de verdade
  // todas as mensagens, e só o admin pode fazer isso (ver 1c e 3c).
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

  // 1c. No chat de grupo, escutar o documento do clã para saber se eu
  // sou o administrador (criadorUid): só o admin vê o botão "Apagar
  // conversa". O criadorUid nunca muda (as regras só permitem alterar
  // `membros`), então um getDoc bastaria; o onSnapshot mantém o botão
  // correto se o clã for apagado enquanto o chat está aberto. A leitura
  // do grupo é permitida porque só membros leem o documento do clã.
  // souAdminGrupo é derivado de dadosGrupo (e não um estado próprio)
  // para não precisar de setState síncrono no corpo do efeito.
  useEffect(() => {
    if (tipo !== 'grupo' || !chatIdFinal) return

    const unsub = onSnapshot(
      doc(db, 'grupos', chatIdFinal),
      (snap) => {
        setDadosGrupo(snap.exists() ? snap.data() : null)
      },
      (err) => {
        console.error('Erro ao escutar clã:', err)
        setDadosGrupo(null)
      }
    )

    return () => unsub()
  }, [chatIdFinal, tipo])

  const souAdminGrupo = tipo === 'grupo' && dadosGrupo?.criadorUid === user?.uid

  // Carregar uma página mais antiga do histórico (50 por vez, a partir
  // da mensagem mais antiga já carregada). Sem isso, as mensagens além
  // das 50 mais recentes ficariam inalcançáveis.
  const carregarMaisAntigas = async () => {
    if (carregandoAntigas || !temMaisAntigas || !chatIdFinal || !tipo) return
    const todas = [...mensagensAntigas, ...mensagens]
    const maisAntiga = todas[0]
    if (!maisAntiga?.createdAt) return
    let collectionRef
    if (tipo === 'grupo') {
      collectionRef = collection(db, 'grupos', chatIdFinal, 'mensagens')
    } else {
      collectionRef = collection(db, 'chats_privados', chatIdFinal, 'mensagens')
    }
    setCarregandoAntigas(true)
    try {
      const q = query(collectionRef, orderBy('createdAt', 'desc'), startAfter(maisAntiga.createdAt), limit(50))
      const snap = await getDocs(q)
      const pagina = []
      snap.forEach((docSnap) => pagina.push({ id: docSnap.id, ...docSnap.data() }))
      pagina.reverse()
      setMensagensAntigas((atual) => [...pagina, ...atual])
      if (pagina.length < 50) setTemMaisAntigas(false)
    } catch (err) {
      console.error('Erro ao carregar mensagens mais antigas:', err)
      toast.showToast('Não foi possível carregar as mensagens mais antigas.', 'error')
    } finally {
      setCarregandoAntigas(false)
    }
  }

  // Ler a conversa limpa o badge: marca como lidas as notificações
  // de mensagem DESTA conversa (origemId = chatId) ao abrir e sempre
  // que uma nova chegar com a conversa aberta. Abrir o chat pelo amigo
  // na lista também limpa o badge dele (a aba Mensagens saiu em
  // 17 dez 2026; o badge mora na lista de amigos).
  useEffect(() => {
    if (!user?.uid || !chatIdFinal) return undefined
    return assinarNotificacoes(user.uid, (lista) => {
      lista
        .filter((n) => n.tipo === 'mensagem' && !n.lida && n.origemId === chatIdFinal)
        .forEach((n) => {
          marcarNotificacaoComoLida(user.uid, n.id).catch(() => {})
        })
    })
  }, [user?.uid, chatIdFinal])

  // Rolar para o final quando novas mensagens chegarem
  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight
  }, [mensagens])

  // Carrega a cor de nickname dos remetentes do histórico (para colorir
  // o nome de quem enviou). Só busca os uids ainda não carregados.
  useEffect(() => {
    const ids = [...new Set([...mensagensAntigas, ...mensagens].map((m) => m.senderId).filter(Boolean))]
    const faltando = ids.filter((uid) => uid !== user?.uid && !coresCarregadasRef.current.has(uid))
    if (faltando.length === 0) return
    faltando.forEach((uid) => coresCarregadasRef.current.add(uid))
    let cancelado = false
    buscarUsuariosPorListaIds(faltando)
      .then((perfis) => {
        if (cancelado) return
        setCoresNick((atual) => {
          const novo = { ...atual }
          perfis.forEach((p) => { novo[p.id] = corNickname(p) })
          return novo
        })
      })
      .catch((err) => console.error('Erro ao carregar cor de nickname:', err))
    return () => { cancelado = true }
  }, [mensagens, mensagensAntigas, user?.uid])

  // 2. Enviar Mensagem garantindo a criação do documento do chat privado
  const enviarMensagem = async (t, emote = null, fotoURL = null) => {
    if (!t || !chatIdFinal || !user?.uid) return

    if (tipo === 'privado') {
      // Garante que o documento principal do chat privado existe no Firestore
      const chatDocRef = doc(db, 'chats_privados', chatIdFinal)
      const chatSnap = await getDoc(chatDocRef)
      if (!chatSnap.exists()) {
        await setDoc(chatDocRef, {
          participantes: [user.uid, id]
        })
      } else if (Array.isArray(chatSnap.data().ocultoPor) && chatSnap.data().ocultoPor.includes(user.uid)) {
        // Mensagem nova faz a conversa voltar a aparecer para quem
        // envia; só a própria entrada sai (as regras só permitem
        // mexer no próprio uid em ocultoPor).
        await updateDoc(chatDocRef, { ocultoPor: arrayRemove(user.uid) })
      }
    }

    let collectionRef
    if (tipo === 'grupo') {
      collectionRef = collection(db, 'grupos', chatIdFinal, 'mensagens')
    } else {
      collectionRef = collection(db, 'chats_privados', chatIdFinal, 'mensagens')
    }

    // Figurinha: `texto` recebe o próprio emoji (a regra exige texto
    // não vazio) e o campo `emote` identifica a mensagem como figurinha,
    // para renderizar o emoji grande sem o balão de texto.
    const msgRef = await addDoc(collectionRef, {
      senderId: user.uid,
      user: nomeExibicao(usuarioDados),
      texto: t,
      ...(emote ? { emote } : {}),
      ...(fotoURL ? { fotoURL } : {}),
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
  }

  const enviar = async () => {
    const t = texto.trim()
    if (!t || !chatIdFinal || !user?.uid || enviando) return
    setTexto('')
    // Volta a altura do textarea ao tamanho inicial
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    setEnviando(true)

    try {
      await enviarMensagem(t)
    } catch (e) {
      console.error("Erro ao enviar mensagem:", e)
      toast.showToast('Erro ao enviar mensagem.', 'error')
      setTexto(t)
    } finally {
      setEnviando(false)
    }
  }

  // Enviar foto da câmera/galeria: lê o arquivo, prepara com os mesmos
  // limites/validações do check-in (prepararFotoParaChat) e envia como
  // mensagem com fotoURL. Se a foto não couber nem reduzida, avisa e
  // não envia nada.
  const enviarFoto = async (e) => {
    const arquivo = e.target.files?.[0]
    // Limpa o input para permitir enviar a mesma foto de novo
    e.target.value = ''
    if (!arquivo || !chatIdFinal || !user?.uid || enviando) return
    if (!arquivo.type.startsWith('image/')) {
      toast.showToast('Escolha um arquivo de imagem.', 'error')
      return
    }
    setEnviando(true)
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(new Error('Não foi possível ler a foto.'))
        reader.readAsDataURL(arquivo)
      })
      const fotoURL = await prepararFotoParaChat(dataUrl)
      if (!fotoURL) {
        toast.showToast('A foto era grande demais para o chat e não foi enviada.', 'error')
        return
      }
      await enviarMensagem('📷 Foto', null, fotoURL)
    } catch (err) {
      console.error('Erro ao enviar foto no chat:', err)
      toast.showToast('Não foi possível enviar a foto.', 'error')
    } finally {
      setEnviando(false)
    }
  }

  // Textarea auto-expansível: cresce até 120px e depois rola por dentro.
  const ajustarAlturaTextarea = () => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }

  const handleKeyTextarea = (e) => {
    // Enter envia; Shift+Enter quebra a linha.
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      enviar()
    }
  }

  // Envia uma figurinha comprada na Loja como mensagem.
  const enviarEmote = async (emoji) => {
    if (!emoji || !chatIdFinal || !user?.uid) return
    setMostrarEmotes(false)
    try {
      await enviarMensagem(emoji, emoji)
    } catch (e) {
      console.error('Erro ao enviar figurinha:', e)
      toast.showToast('Erro ao enviar figurinha.', 'error')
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
        // dados.id/nome são de QUEM ENVIOU: quem recebe abre o chat
        // com o remetente. Antes iam id/nome do destinatário (o
        // contexto de quem enviou) e a notificação abria um chat da
        // pessoa com ela mesma.
        dados: { tipo: 'privado', id: user.uid, nome: nomeExibicao(usuarioDados) },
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
      onNavigate('amigos', { abaAmigos: 'amigos' })
    } catch (e) {
      console.error('Erro ao apagar conversa:', e)
      toast.showToast('Não foi possível apagar a conversa.', 'error')
    }
  }

  // 3c. Apagar a conversa do clã (só o administrador): apaga TODAS as
  // mensagens do chat do clã, para todos os membros — não é um "esconder
  // só para mim" como no privado. O Firestore limita cada batch a 500
  // escritas, então as mensagens são apagadas em lotes de até 500 por
  // rodada, repetindo enquanto houver mensagens (também cobre mensagens
  // que chegarem durante a limpeza). Trava de segurança: no máximo 20
  // rodadas (10 mil mensagens) para não entrar em loop se alguém estiver
  // enviando sem parar. A regra de grupos/{id}/mensagens só permite o
  // delete ao autor ou ao criador do grupo — um membro comum que chamar
  // esta função direto pelo console recebe 403 em cada delete.
  const apagarConversaGrupo = async () => {
    if (tipo !== 'grupo' || !souAdminGrupo) return
    if (!window.confirm('Apagar TODAS as mensagens deste clã? Isso apaga a conversa para todos os membros e não pode ser desfeito.')) return
    if (!chatIdFinal) return

    try {
      const mensagensRef = collection(db, 'grupos', chatIdFinal, 'mensagens')
      let totalApagadas = 0
      for (let rodada = 0; rodada < 20; rodada++) {
        const snap = await getDocs(query(mensagensRef, limit(500)))
        if (snap.empty) break
        const batch = writeBatch(db)
        snap.docs.forEach((d) => batch.delete(d.ref))
        await batch.commit()
        totalApagadas += snap.size
        if (snap.size < 500) break
      }
      toast.showToast(
        totalApagadas === 0
          ? 'A conversa do clã já estava vazia.'
          : `Conversa do clã apagada (${totalApagadas} ${totalApagadas === 1 ? 'mensagem' : 'mensagens'}).`,
        'success'
      )
    } catch (e) {
      console.error('Erro ao apagar conversa do clã:', e)
      toast.showToast('Não foi possível apagar a conversa do clã.', 'error')
    }
  }

  // Mensagens a exibir: no chat privado, quem apagou a conversa só vê as
  // mensagens enviadas DEPOIS de apagar. Mensagem com createdAt nulo
  // (pendente, acabou de ser enviada) sempre aparece. Sem apagadoEm, tudo.
  const apagadoEmUid = tipo === 'privado' && user?.uid && apagadoEm ? apagadoEm[user.uid] : null
  const filtrarPorApagado = (lista) => apagadoEmUid
    ? lista.filter((m) => {
        if (!m.createdAt) return true
        const ts = typeof m.createdAt.toMillis === 'function' ? m.createdAt.toMillis() : null
        return ts === null ? true : ts > apagadoEmUid.toMillis()
      })
    : lista
  const mensagensVisiveis = [...filtrarPorApagado(mensagensAntigas), ...filtrarPorApagado(mensagens)]

  return (
    <section className="space-y-4 flex flex-col h-[calc(100vh-160px)] fade-in">
      <div className="flex justify-between items-center gap-2 border-b border-gray-800 pb-2">
        <button onClick={() => (tipo === 'grupo' ? onNavigate('grupos') : onNavigate('amigos', { abaAmigos: 'amigos' }))} className="shrink-0 text-xs text-brand flex items-center gap-1 font-bold">
          <ArrowLeft className="icone" aria-hidden="true" /> Voltar
        </button>
        <h2 className="flex-1 min-w-0 truncate text-center text-base font-bold text-brand">{tipo === 'grupo' ? `Clã: ${nome}` : `Chat com ${nomeExibido}`}</h2>
        {tipo === 'privado' ? (
          // "Apagar só para mim": esconde a conversa da minha lista; a
          // outra pessoa continua vendo tudo.
          <button
            onClick={apagarConversa}
            className="shrink-0 text-red-400/80 hover:text-red-400 text-[11px] font-bold px-2 py-2 rounded-lg flex items-center gap-1"
          >
            <Trash2 className="icone" aria-hidden="true" /> Apagar só para mim
          </button>
        ) : souAdminGrupo ? (
          // Chat de grupo, sou o admin do clã: "Apagar conversa" apaga
          // TODAS as mensagens para todos os membros (ver 3c). Membro
          // comum não vê botão nenhum aqui — só apaga as próprias
          // mensagens, uma a uma, no balão de cada uma.
          <button
            onClick={apagarConversaGrupo}
            title="Apagar TODAS as mensagens deste clã, para todos os membros"
            className="shrink-0 text-red-400/80 hover:text-red-400 text-[11px] font-bold px-2 py-2 rounded-lg flex items-center gap-1"
          >
            <Trash2 className="icone" aria-hidden="true" /> Apagar conversa
          </button>
        ) : (
          <span className="shrink-0 w-2"></span>
        )}
      </div>

      <div ref={boxRef} className="bg-cardBg p-4 rounded-xl border border-gray-800 flex-1 overflow-y-auto space-y-3">
        {carregando ? (
          <p className="text-xs text-gray-500 text-center mt-4 animate-pulse">A carregar mensagens...</p>
        ) : erroCarregar ? (
          <div className="text-center mt-4 space-y-2">
            <p className="text-red-400 text-sm font-bold">Não foi possível carregar as mensagens.</p>
            <button
              onClick={() => setTentativa((t) => t + 1)}
              className="text-xs text-brand font-bold underline"
            >
              Tentar novamente
            </button>
          </div>
        ) : mensagensVisiveis.length === 0 ? (
          <EstadoVazio
            simples
            icone="message-circle"
            titulo="Nenhuma mensagem ainda."
            texto="Diga olá e comece a conversa — as mensagens aparecem aqui."
            acaoLabel="Escrever mensagem"
            onAcao={() => textareaRef.current?.focus()}
          />
        ) : (
          <>
          {(mensagens.length >= 50 || mensagensAntigas.length > 0) && temMaisAntigas && (
            <div className="text-center">
              <button
                onClick={carregarMaisAntigas}
                disabled={carregandoAntigas}
                className="text-xs text-brand font-bold underline disabled:opacity-50 py-2 px-2"
              >
                {carregandoAntigas ? 'A carregar...' : 'Carregar mensagens mais antigas'}
              </button>
            </div>
          )}
          {mensagensVisiveis.map((m) => {
            const souEu = m.senderId === user?.uid
            // Cor do nickname de quem enviou (a própria vem do perfil
            // logado; a dos outros, do mapa carregado do histórico).
            const corRemetente = souEu ? corNickname(usuarioDados) : coresNick[m.senderId]
            return (
              <div key={m.id} className={`flex flex-col ${souEu ? 'items-end' : 'items-start'}`}>
                <span
                  className="text-[9px] mb-0.5"
                  style={corRemetente ? { color: corRemetente } : { color: '#6b7280' }}
                >{m.user}</span>
                {m.tipo === 'checkin' && (
                  <span className="text-[9px] text-brand font-bold mb-0.5">🏋️ Check-in</span>
                )}
                {/* SEGURANÇA (FUNC-5): conteúdo do remetente NUNCA é
                    interpretado como HTML/JS — o JSX escapa texto por
                    padrão e aqui não há dangerouslySetInnerHTML em lugar
                    nenhum. `m.user` e `m.texto` são texto; `m.emote` só
                    vira figurinha grande se for do catálogo (ver
                    ehEmoteValido) — valor arbitrário cai no balão de
                    texto normal; `m.fotoURL` só vira <img> se for
                    https:// ou data:image/ (ver ehFotoSegura). */}
                {m.emote && ehEmoteValido(m.emote) ? (
                  // Figurinha: emoji grande, sem o balão de texto normal.
                  <span className="text-5xl leading-none select-none" title={m.texto}>{m.emote}</span>
                ) : (
                  <div
                    className={`p-2.5 rounded-xl text-xs max-w-[80%] break-words ${
                      souEu ? 'bg-brand text-black font-semibold' : 'bg-gray-800 text-white'
                    }`}
                  >
                    {m.fotoURL && ehFotoSegura(m.fotoURL) && (
                      <img src={m.fotoURL} alt="Foto do check-in" loading="lazy" decoding="async" className="rounded-lg max-h-48 w-full object-cover mb-1" />
                    )}
                    {m.texto}
                  </div>
                )}
                {/* Hora da mensagem (HH:mm hoje, data + hora nos outros dias) */}
                {formatarHoraMensagem(m.createdAt) && (
                  <span className="text-[9px] text-gray-500 mt-0.5">
                    {formatarHoraMensagem(m.createdAt)}
                  </span>
                )}
                {souEu && (
                  <button
                    onClick={() => apagarMensagem(m.id)}
                    title="Apagar mensagem"
                    className="text-[11px] font-bold text-gray-500 hover:text-red-400 mt-0.5 px-2 py-1.5 min-h-[32px] rounded-lg flex items-center gap-1"
                  >
                    <Trash2 className="icone" aria-hidden="true" /> Apagar
                  </button>
                )}
              </div>
            )
          })}
          </>
        )}
      </div>

      {/* Seletor de figurinhas compradas na Loja */}
      {mostrarEmotes && (
        <div className="bg-cardBg p-3 rounded-xl border border-gray-800 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-gray-300">Suas figurinhas</p>
            <button
              onClick={() => setMostrarEmotes(false)}
              aria-label="Fechar figurinhas"
              className="text-gray-400 hover:text-white text-sm leading-none px-1"
            >
              ×
            </button>
          </div>
          {meusEmotes.length === 0 ? (
            <div className="space-y-2">
              <p className="text-xs text-gray-400">Você ainda não tem figurinhas. Compre na Loja para usar no chat.</p>
              <button
                onClick={() => onNavigate && onNavigate('loja')}
                className="bg-brand text-black font-bold px-3 py-2 rounded-lg text-xs hover:opacity-90"
              >
                Ir para a Loja
              </button>
            </div>
          ) : (
            <div className="flex gap-2 flex-wrap">
              {meusEmotes.map((emote) => (
                <button
                  key={emote.id}
                  onClick={() => enviarEmote(emote.icone)}
                  title={emote.nome}
                  className="w-12 h-12 rounded-xl bg-gray-900 border border-gray-700 hover:border-brand transition-colors flex items-center justify-center text-2xl"
                >
                  {emote.icone}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2 items-end">
        <button
          onClick={() => setMostrarEmotes((v) => !v)}
          title="Enviar figurinha"
          aria-label="Enviar figurinha"
          className={`shrink-0 px-3 py-3 rounded-lg border text-lg transition-colors ${mostrarEmotes ? 'bg-brand text-black border-brand' : 'bg-gray-900 border-gray-700 text-gray-200 hover:border-brand'}`}
        >
          <Smile className="icone" aria-hidden="true" />
        </button>
        {/* Anexo de foto: galeria e câmera são botões separados, para
            tirar a foto na hora sem passar pelo seletor. Mesmos
            limites e validações do check-in (prepararFotoParaChat). */}
        <button
          onClick={() => !enviando && fotoInputRef.current?.click()}
          disabled={enviando}
          title="Enviar foto da galeria"
          aria-label="Enviar foto da galeria"
          className="shrink-0 px-3 py-3 rounded-lg border bg-gray-900 border-gray-700 text-gray-200 hover:border-brand transition-colors disabled:opacity-50"
        >
          <Image className="icone" aria-hidden="true" />
        </button>
        <input
          ref={fotoInputRef}
          type="file"
          accept="image/*"
          onChange={enviarFoto}
          className="hidden"
        />
        <button
          onClick={() => !enviando && cameraInputRef.current?.click()}
          disabled={enviando}
          title="Tirar foto agora"
          aria-label="Tirar foto agora"
          className="shrink-0 px-3 py-3 rounded-lg border bg-gray-900 border-gray-700 text-gray-200 hover:border-brand transition-colors disabled:opacity-50"
        >
          <Camera className="icone" aria-hidden="true" />
        </button>
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={enviarFoto}
          className="hidden"
        />
        <textarea
          ref={textareaRef}
          rows={1}
          value={texto}
          onChange={(e) => { setTexto(e.target.value); ajustarAlturaTextarea() }}
          onKeyDown={handleKeyTextarea}
          placeholder="Digite sua mensagem..."
          className="flex-1 bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand resize-none overflow-y-auto max-h-[120px]"
        />
        <button
          onClick={enviar}
          disabled={enviando || !texto.trim()}
          aria-label="Enviar mensagem"
          className="bg-brand text-black font-bold px-4 py-3 rounded-lg hover:opacity-90 disabled:opacity-50"
        >
          {enviando ? (
            <LoaderCircle className="icone animate-spin" aria-hidden="true" />
          ) : (
            <Send className="icone" aria-hidden="true" />
          )}
        </button>
      </div>
      <p className="text-[10px] text-gray-600 mt-1.5 pl-1">Enter envia • Shift+Enter quebra a linha</p>
    </section>
  )
}
