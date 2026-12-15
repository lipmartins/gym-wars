import React, { useState, useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { db } from '../firebase'
import { QrCode, ScanLine, Copy, Check, X, Image, ChevronRight, HandFist, Heart, MessageCircle, MessagesSquare, Search, Send, Trash2, UserPlus, Users } from 'lucide-react'
import { criarConteudoQrAmigo, extrairNicknameDoQr, gerarQrDataUrl } from '../utils/qrCode'
import { notificarConviteAmizade, assinarNotificacoes, marcarTodasComoLidas } from '../utils/notificacoes'
import { deduplicarUsuarios, nomeExibicao } from '../utils/firestoreHelpers'
import { corNickname } from '../utils/loja'
import { calcularProgressoRPG } from '../lib/constants'
import FeedAmigos from '../components/FeedAmigos'
import EstadoVazio from '../components/EstadoVazio'
import { ModalDesafiarDuelo } from '../components/ModalDuelo'
import { desafiarAmigo, listarDuelosDoUsuario, STATUS_DUELO } from '../utils/duelos'
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  doc, 
  getDoc, 
  updateDoc, 
  arrayUnion, 
  arrayRemove, 
  deleteDoc, 
  getDocs,
  limit,
  orderBy,
  serverTimestamp,
  setDoc
} from 'firebase/firestore'

// Tela de Amigos em três abas internas (decisão do Filipe, 11 dez 2026):
// Feed (check-ins dos amigos) | Amigos (lista, busca, QR, pedidos) |
// Mensagens (conversas privadas). Antes o feed ficava espremido no topo
// da aba Amigos e atrapalhava a visibilidade. Abre no Feed; quem chega
// por notificação cai na aba certa via context.abaAmigos ('amigos' para
// convite de amizade, 'chats' para mensagem/volta de conversa).
const ABAS_INTERNAS = ['feed', 'amigos', 'chats']

export default function AmigosScreen({ onNavigate, context }) {
  const { user, usuarioDados } = useAuth()
  const toast = useToast()

  const [abaAtiva, setAbaAtiva] = useState(
    ABAS_INTERNAS.includes(context?.abaAmigos) ? context.abaAmigos : 'feed'
  )

  // Se uma notificação abrir esta tela já montada pedindo outra aba,
  // troca para ela. O ref evita reaplicar o mesmo contexto depois que o
  // usuário trocar de aba manualmente.
  const contextoAplicadoRef = useRef(context)
  useEffect(() => {
    if (context !== contextoAplicadoRef.current) {
      contextoAplicadoRef.current = context
      if (ABAS_INTERNAS.includes(context?.abaAmigos)) {
        setAbaAtiva(context.abaAmigos)
      }
    }
  }, [context])

  // Troca manual de aba interna também atualiza a URL (substituindo a
  // entrada atual): atualizar a página mantém Feed/Amigos/Mensagens,
  // sem empilhar uma entrada de histórico para cada toque.
  const trocarAbaInterna = (aba) => {
    setAbaAtiva(aba)
    if (onNavigate) onNavigate('amigos', { abaAmigos: aba }, { substituir: true })
  }
  const [nickBusca, setNickBusca] = useState('')
  const [loading, setLoading] = useState(false)
    
  const [amigosDetalhes, setAmigosDetalhes] = useState([])
  // Enquanto os detalhes dos amigos carregam, mostra "Carregando..." em
  // vez da mensagem de lista vazia (antes, ela piscava por um instante
  // mesmo para quem já tinha amigos).
  const [carregandoAmigos, setCarregandoAmigos] = useState(true)
  const [solicitacoesRecebidas, setSolicitacoesRecebidas] = useState([])
  const [solicitacoesEnviadas, setSolicitacoesEnviadas] = useState([])
  const [todosUsuarios, setTodosUsuarios] = useState([])
  // Uids de amigos com quem já existe um duelo ativo nesta semana
  const [duelosAtivosUids, setDuelosAtivosUids] = useState(new Set())
  const [desafiandoUid, setDesafiandoUid] = useState(null)
  // Amigo aguardando confirmação no pop-up de duelo (null = fechado)
  const [amigoParaDesafiar, setAmigoParaDesafiar] = useState(null)
  // Ids dos chats privados que o usuário logado apagou só para si
  // (campo ocultoPor no documento chats_privados/{chatId})
  const [chatsOcultos, setChatsOcultos] = useState(new Set())
  // Notificações de mensagem não lidas (badge da aba Mensagens). Reusa a
  // mesma escuta do sininho — os chats não guardam contador de não lidas.
  const [notificacoesMensagem, setNotificacoesMensagem] = useState([])

  // QR Code: exibir o próprio QR e ler o QR de outro usuário
  const [mostrarMeuQr, setMostrarMeuQr] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [carregandoQr, setCarregandoQr] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [lendoQr, setLendoQr] = useState(false)
  const [erroCamera, setErroCamera] = useState('')
  const [nickManual, setNickManual] = useState('')
  // Ref do scanner (para o fallback por foto da galeria) e do input de arquivo
  const scannerRef = useRef(null)
  const inputFotoQrRef = useRef(null)

  const meusAmigosUids = usuarioDados?.amigos || []

  // 1. Buscar usuários por nickname (consulta por prefixo, sem baixar a coleção inteira)
  useEffect(() => {
    const termo = nickBusca.trim().toLowerCase()
    if (!termo || !user?.uid) return

    let cancelado = false
    async function buscarUsuarios() {
      try {
        // orderBy('nickname'): o filtro por faixa de nickname EXIGE a
        // ordenação por nickname (primeiro orderBy = campo do filtro), e
        // as regras do Firestore só permitem listagem da coleção `users`
        // ao admin ou às consultas limitadas do app — a busca por
        // nickname é uma delas (ordenada por nickname, no máximo 25 docs).
        const q = query(
          collection(db, 'users'),
          where('nickname', '>=', termo),
          where('nickname', '<=', termo + '\uf8ff'),
          orderBy('nickname'),
          limit(25)
        )
        const querySnapshot = await getDocs(q)
        if (cancelado) return
        const lista = []
        querySnapshot.forEach((docSnap) => {
          if (docSnap.id !== user.uid) {
            lista.push({ id: docSnap.id, ...docSnap.data() })
          }
        })
        setTodosUsuarios(deduplicarUsuarios(lista))
      } catch (err) {
        console.error('Erro ao buscar usuários:', err)
      }
    }
    buscarUsuarios()
    return () => { cancelado = true }
  }, [nickBusca, user?.uid])

  // 2. Carregar Detalhes dos Amigos
  useEffect(() => {
    let mounted = true
    async function loadAmigos() {
      if (mounted) setCarregandoAmigos(true)
      if (!meusAmigosUids.length) {
        if (mounted) {
          setAmigosDetalhes([])
          setCarregandoAmigos(false)
        }
        return
      }

      try {
        const promises = meusAmigosUids.map((uid) => getDoc(doc(db, 'users', uid)))
        const snapshots = await Promise.all(promises)
        const lista = snapshots
          .filter((snap) => snap.exists())
          .map((snap) => ({ id: snap.id, ...snap.data() }))

        if (mounted) {
          setAmigosDetalhes(lista)
          setCarregandoAmigos(false)
        }
      } catch (err) {
        console.error("Erro ao carregar amigos:", err)
        if (mounted) setCarregandoAmigos(false)
      }
    }

    loadAmigos()
    return () => { mounted = false }
  }, [JSON.stringify(meusAmigosUids)])

  // 2b. Duelos ativos nesta semana (para desabilitar "Desafiar" quando
  // já existe um duelo pendente ou aceito com o amigo)
  const recarregarDuelosAtivos = async () => {
    if (!user?.uid) return
    try {
      const duelos = await listarDuelosDoUsuario(user.uid)
      const ativos = duelos.filter(
        (d) => d.status === STATUS_DUELO.PENDENTE || d.status === STATUS_DUELO.ACEITO
      )
      const uids = new Set(
        ativos.map((d) => (d.desafiadorUid === user.uid ? d.desafiadoUid : d.desafiadorUid))
      )
      setDuelosAtivosUids(uids)
    } catch (err) {
      console.error('Erro ao carregar duelos ativos:', err)
    }
  }

  useEffect(() => {
    let cancelado = false
    async function carregar() {
      if (!user?.uid) return
      try {
        const duelos = await listarDuelosDoUsuario(user.uid)
        if (cancelado) return
        const ativos = duelos.filter(
          (d) => d.status === STATUS_DUELO.PENDENTE || d.status === STATUS_DUELO.ACEITO
        )
        setDuelosAtivosUids(
          new Set(
            ativos.map((d) => (d.desafiadorUid === user.uid ? d.desafiadoUid : d.desafiadorUid))
          )
        )
      } catch (err) {
        console.error('Erro ao carregar duelos ativos:', err)
      }
    }
    carregar()
    return () => { cancelado = true }
  }, [user?.uid])

  // 2c. Conversas apagadas só para mim: escuta os chats privados do usuário
  // e marca os chatIds em que o uid logado está no campo ocultoPor. A aba
  // "chats" esconde essas conversas; uma mensagem nova limpa o ocultoPor
  // e a conversa volta a aparecer (ver ChatScreen.enviar).
  useEffect(() => {
    if (!user?.uid) return

    const qChats = query(
      collection(db, 'chats_privados'),
      where('participantes', 'array-contains', user.uid)
    )

    const unsub = onSnapshot(qChats, (snapshot) => {
      const ocultos = new Set()
      snapshot.forEach((docSnap) => {
        const data = docSnap.data()
        if (Array.isArray(data.ocultoPor) && data.ocultoPor.includes(user.uid)) {
          ocultos.add(docSnap.id)
        }
      })
      setChatsOcultos(ocultos)
    }, (err) => {
      console.error('Erro ao carregar conversas ocultas:', err)
    })

    return () => unsub()
  }, [user?.uid])

  // 2d. Badge da aba Mensagens: notificações do tipo 'mensagem' não
  // lidas. Ao abrir a aba, marca essas notificações como lidas (o
  // usuário já viu que tem mensagem; o sininho acompanha).
  useEffect(() => {
    if (!user?.uid) return
    return assinarNotificacoes(user.uid, (lista) => {
      setNotificacoesMensagem(lista.filter((n) => n.tipo === 'mensagem' && !n.lida))
    })
  }, [user?.uid])

  useEffect(() => {
    if (abaAtiva === 'chats' && user?.uid && notificacoesMensagem.length > 0) {
      marcarTodasComoLidas(user.uid, notificacoesMensagem).catch(() => {})
    }
    // Inclui o tamanho da lista para cobrir a chegada das notificações
    // depois de entrar na aba; ao marcar como lidas, o snapshot volta
    // com a lista vazia e o efeito não redispara.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abaAtiva, user?.uid, notificacoesMensagem.length])

  // 3. Carregar Solicitações Recebidas e Enviadas em Tempo Real
  useEffect(() => {
    if (!user?.uid) return

    const qRecebidas = query(
      collection(db, 'solicitacoes_amizade'),
      where('paraUid', '==', user.uid),
      where('status', '==', 'pendente')
    )

    const unsubRecebidas = onSnapshot(qRecebidas, async (snapshot) => {
      // Promise.all em vez de for/await sequencial (N+1): busca os
      // perfis de todos os remetentes em paralelo.
      const solics = (await Promise.all(
        snapshot.docs.map(async (docSnap) => {
          const data = docSnap.data()
          const deUserSnap = await getDoc(doc(db, 'users', data.deUid))
          if (!deUserSnap.exists()) return null
          return {
            id: docSnap.id,
            ...data,
            usuarioRelacionado: { id: deUserSnap.id, ...deUserSnap.data() }
          }
        })
      )).filter(Boolean)
      setSolicitacoesRecebidas(solics)
    })

    const qEnviadas = query(
      collection(db, 'solicitacoes_amizade'),
      where('deUid', '==', user.uid),
      where('status', '==', 'pendente')
    )

    const unsubEnviadas = onSnapshot(qEnviadas, async (snapshot) => {
      // Promise.all em vez de for/await sequencial (N+1).
      const solics = (await Promise.all(
        snapshot.docs.map(async (docSnap) => {
          const data = docSnap.data()
          const paraUserSnap = await getDoc(doc(db, 'users', data.paraUid))
          if (!paraUserSnap.exists()) return null
          return {
            id: docSnap.id,
            ...data,
            usuarioRelacionado: { id: paraUserSnap.id, ...paraUserSnap.data() }
          }
        })
      )).filter(Boolean)
      setSolicitacoesEnviadas(solics)
    })

    return () => {
      unsubRecebidas()
      unsubEnviadas()
    }
  }, [user?.uid])

  // 4. Enviar Solicitação de Amizade
  const handleEnviarSolicitacaoPorAlvo = async (alvoId) => {
    setLoading(true)
    try {
      if (meusAmigosUids.includes(alvoId)) {
        toast.showToast('Este usuário já é seu amigo!', 'info')
        return
      }

      // M-6: id determinístico deUid_paraUid (exigido pelas regras do
      // Firestore) — o mesmo pedido não pode ser criado N vezes (dedupe
      // contra flood de convites e de notificações). Se já houver um
      // pedido pendente, não recria: setDoc num doc existente seria
      // update, e update é negado pelas regras.
      const solicitacaoId = `${user.uid}_${alvoId}`
      const existente = await getDoc(doc(db, 'solicitacoes_amizade', solicitacaoId))
      if (existente.exists()) {
        toast.showToast('Solicitação já enviada — aguardando resposta.', 'info')
        return
      }

      await setDoc(doc(db, 'solicitacoes_amizade', solicitacaoId), {
        deUid: user.uid,
        paraUid: alvoId,
        status: 'pendente',
        criadoEm: new Date().toISOString()
      })

      // Notificação instantânea para quem recebeu o convite (fire-and-forget:
      // se falhar, a central deriva o convite pendente na próxima abertura)
      notificarConviteAmizade(
        alvoId,
        nomeExibicao(usuarioDados),
        solicitacaoId
      ).catch((err) => console.error('Erro ao notificar convite de amizade:', err))

      toast.showToast('Solicitação enviada!', 'success')
    } catch (err) {
      toast.showToast('Erro ao enviar solicitação.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // 5. Aceitar Solicitação
  const handleAceitarSolicitacao = async (solic) => {
    try {
      const meuUserRef = doc(db, 'users', user.uid)
      const outroUserRef = doc(db, 'users', solic.deUid)

      await updateDoc(meuUserRef, { amigos: arrayUnion(solic.deUid) })
      await updateDoc(outroUserRef, { amigos: arrayUnion(user.uid) })

      await deleteDoc(doc(db, 'solicitacoes_amizade', solic.id))
      toast.showToast('Amizade aceita!', 'success')
    } catch (err) {
      console.error("Erro ao aceitar amizade:", err)
      toast.showToast('Erro ao aceitar amizade.', 'error')
    }
  }

  // 6. Recusar ou Cancelar Solicitação
  const handleRemoverSolicitacao = async (solicId) => {
    try {
      await deleteDoc(doc(db, 'solicitacoes_amizade', solicId))
      toast.showToast('Solicitação removida.', 'info')
    } catch (err) {
      toast.showToast('Erro ao processar.', 'error')
    }
  }

  // 7. Excluir Amigo
  const handleExcluirAmigo = async (amigoUid, amigoNome) => {
    if (!window.confirm(`Deseja desfazer a amizade com ${amigoNome}?`)) return

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        amigos: arrayRemove(amigoUid)
      })
      await updateDoc(doc(db, 'users', amigoUid), {
        amigos: arrayRemove(user.uid)
      })
      toast.showToast('Amigo removido.', 'info')
    } catch (err) {
      toast.showToast('Erro ao remover amigo.', 'error')
    }
  }

  // 8. Abrir Chat com Amigo
  const handleAbrirChatComAmigo = (amigo) => {
    onNavigate('chat', {
      tipo: 'privado',
      id: amigo.id,
      nome: nomeExibicao(amigo)
    })
  }

  // 8a. Apagar a conversa só para mim: esconde a conversa da minha lista;
  // a outra pessoa continua vendo tudo. Uma mensagem nova faz a conversa
  // voltar a aparecer para os dois.
  const handleApagarConversa = async (amigo) => {
    if (!user?.uid || !amigo?.id) return
    if (!window.confirm('Apagar esta conversa só para você? A outra pessoa continuará vendo as mensagens.')) return

    const chatId = [user.uid, amigo.id].sort().join('_')
    try {
      await updateDoc(doc(db, 'chats_privados', chatId), {
        [`apagadoEm.${user.uid}`]: serverTimestamp(),
        ocultoPor: arrayUnion(user.uid)
      })
      toast.showToast('Conversa apagada só para você.', 'success')
    } catch (err) {
      console.error('Erro ao apagar conversa:', err)
      toast.showToast('Não foi possível apagar a conversa.', 'error')
    }
  }

  // 8b. Desafiar amigo para um duelo 1x1 na semana atual. O botão só
  // abre o pop-up de benefícios (ModalDesafiarDuelo); o envio de verdade
  // acontece aqui, ao confirmar no pop-up.
  const handleDesafiarAmigo = async (amigo) => {
    if (!user?.uid || amigo.id === user.uid) return
    if (duelosAtivosUids.has(amigo.id)) {
      toast.showToast('Você já tem um duelo ativo com este amigo nesta semana.', 'info')
      return
    }
    setDesafiandoUid(amigo.id)
    const resultado = await desafiarAmigo(user.uid, amigo.id)
    setDesafiandoUid(null)
    if (!resultado.sucesso) {
      toast.showToast(resultado.erro || 'Erro ao enviar o desafio.', 'error')
      return
    }
    await recarregarDuelosAtivos()
    setAmigoParaDesafiar(null)
    toast.showToast(`Desafio enviado para ${nomeExibicao(amigo)}!`, 'success')
  }

  // 9. Meu QR Code: gera a imagem codificando `gymwars:amigo:<nickname>`
  const handleMostrarMeuQr = async () => {
    if (mostrarMeuQr) {
      setMostrarMeuQr(false)
      return
    }
    const nick = usuarioDados?.nickname
    if (!nick) {
      toast.showToast('Seu nickname ainda não foi carregado.', 'error')
      return
    }
    setCarregandoQr(true)
    try {
      const url = await gerarQrDataUrl(criarConteudoQrAmigo(nick))
      setQrDataUrl(url)
      setMostrarMeuQr(true)
    } catch (err) {
      console.error('Erro ao gerar QR Code:', err)
      toast.showToast('Não foi possível gerar o QR Code.', 'error')
    } finally {
      setCarregandoQr(false)
    }
  }

  const handleCopiarNickname = async () => {
    const nick = usuarioDados?.nickname
    if (!nick) return
    try {
      await navigator.clipboard.writeText(nick)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch (err) {
      toast.showToast('Não foi possível copiar o nickname.', 'error')
    }
  }

  // 10. Ler QR Code: abre a câmera e decodifica o QR do amigo.
  // O scanner é iniciado/parado por efeito, para o elemento
  // #qr-reader já estar montado quando o Html5Qrcode for criado.
  // A câmera é iniciada pelo ID da câmera traseira (listada com
  // getCameras()), que é mais confiável no iOS do que passar
  // { facingMode: 'environment' } direto no start; se falhar, tenta
  // o facingMode como fallback. Se a câmera não abrir, o usuário
  // ainda pode ler o QR de uma foto da galeria (handleEscolherFotoQr).
  const handleQrLido = (texto) => {
    const nick = extrairNicknameDoQr(texto)
    if (!nick) {
      toast.showToast('QR lido, mas não é um QR Code do Gym Wars.', 'error')
      return
    }
    if (nick === (usuarioDados?.nickname || '').toLowerCase()) {
      toast.showToast('Esse é o seu próprio QR Code!', 'info')
      return
    }
    setLendoQr(false)
    setNickBusca(nick)
    toast.showToast(`QR lido! Usuário @${nick} encontrado abaixo.`, 'success')
  }

  // Fallback por foto: decodifica o QR de uma imagem da galeria.
  // O input NÃO tem `capture`, para abrir a galeria e não a câmera.
  const handleEscolherFotoQr = async (e) => {
    const arquivo = e.target.files?.[0]
    // Limpa o input para permitir escolher a mesma foto de novo
    e.target.value = ''
    if (!arquivo) return
    const scanner = scannerRef.current
    if (!scanner) {
      toast.showToast('Leitor não disponível. Feche e abra a leitura de novo.', 'error')
      return
    }
    try {
      // Se a câmera estiver rodando, para antes de decodificar a foto
      if (scanner.isScanning) {
        await scanner.stop().catch(() => {})
      }
      const texto = await scanner.scanFile(arquivo, false)
      handleQrLido(texto)
    } catch (err) {
      console.error('Erro ao ler QR da foto:', err)
      toast.showToast('Não foi possível ler o QR Code dessa foto.', 'error')
    }
  }

  useEffect(() => {
    if (!lendoQr) return

    let cancelado = false
    let scanner = null

    // Mensagem de erro conforme o motivo da falha (err.name do getUserMedia)
    const mensagemErroCamera = (err) => {
      switch (err?.name) {
        case 'NotAllowedError':
          return 'A permissão da câmera foi negada. Ative a câmera nas configurações do navegador e tente de novo.'
        case 'NotFoundError':
          return 'Nenhuma câmera foi encontrada neste aparelho. Use a foto da galeria ou a busca manual abaixo.'
        case 'NotReadableError':
          return 'A câmera está sendo usada por outro aplicativo. Feche o outro aplicativo e tente de novo.'
        case 'OverconstrainedError':
          return 'Não foi possível abrir a câmera traseira. Use a foto da galeria ou a busca manual abaixo.'
        case 'SecurityError':
          return 'A câmera só funciona em conexão segura (https). Use a foto da galeria ou a busca manual abaixo.'
        default:
          return 'Não foi possível acessar a câmera. Verifique a permissão do navegador ou use a foto da galeria ou a busca manual abaixo.'
      }
    }

    // Escolhe a câmera traseira pela lista de câmeras (label com
    // "back"/"rear"/"traseira"/"environment" ou a última da lista,
    // que costuma ser a traseira no iOS/Android).
    const escolherCameraTraseira = (cameras) => {
      if (!Array.isArray(cameras) || cameras.length === 0) return null
      const traseira = cameras.find((c) =>
        /back|rear|traseira|environment/i.test(c.label || '')
      )
      return traseira || cameras[cameras.length - 1]
    }

    async function iniciarScanner() {
      try {
        // Import dinâmico: a lib de leitura só entra no bundle quando usada
        const { Html5Qrcode } = await import('html5-qrcode')
        if (cancelado) return
        scanner = new Html5Qrcode('qr-reader')
        scannerRef.current = scanner
        const config = { fps: 10, qrbox: { width: 250, height: 250 } }
        const onSucesso = (texto) => handleQrLido(texto)
        const onFalha = () => { /* leituras sem sucesso são ignoradas */ }

        let iniciado = false

        // 1ª tentativa: câmera traseira pelo ID (mais confiável no iOS)
        try {
          const cameras = await Html5Qrcode.getCameras()
          const traseira = escolherCameraTraseira(cameras)
          if (traseira && !cancelado) {
            await scanner.start(traseira.id, config, onSucesso, onFalha)
            iniciado = true
          }
        } catch (errId) {
          console.warn('Falha ao iniciar pela câmera traseira, tentando facingMode:', errId)
        }

        // 2ª tentativa (fallback): restrição facingMode
        if (!iniciado && !cancelado) {
          try {
            await scanner.start({ facingMode: 'environment' }, config, onSucesso, onFalha)
            iniciado = true
          } catch (errFacing) {
            console.error('Erro ao iniciar câmera:', errFacing)
            // Mantém o leitor aberto: o usuário ainda pode usar a galeria
            setErroCamera(mensagemErroCamera(errFacing))
          }
        }
      } catch (err) {
        if (cancelado) return
        console.error('Erro ao iniciar câmera:', err)
        setErroCamera(mensagemErroCamera(err))
      }
    }

    iniciarScanner()

    return () => {
      cancelado = true
      scannerRef.current = null
      if (scanner) {
        scanner.stop().then(() => scanner.clear()).catch(() => {})
      }
    }
    // handleQrLido só usa setState/toast e o nickname atual; não precisa
    // reiniciar o scanner a cada render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lendoQr])

  // 11. Fallback sem câmera: busca manual pelo nickname
  const handleBuscarNickManual = () => {
    const nick = nickManual.replace(/@/g, '').trim().toLowerCase()
    if (!nick) {
      toast.showToast('Digite o nickname do amigo.', 'error')
      return
    }
    setNickBusca(nick)
  }

  const usuariosFiltrados = nickBusca.trim() === '' ? [] : todosUsuarios.filter(u => {
    const termo = nickBusca.toLowerCase()
    const nick = (u.nickname || '').toLowerCase()
    const nome = (u.nome || '').toLowerCase()
    return nick.includes(termo) || nome.includes(termo)
  })

  const idsComSolicitacaoEnviada = solicitacoesEnviadas.map(s => s.paraUid)

  // Conversas da aba "chats": esconde as que o usuário apagou só para si
  const conversasVisiveis = amigosDetalhes.filter((amigo) => {
    const chatId = [user.uid, amigo.id].sort().join('_')
    return !chatsOcultos.has(chatId)
  })

  return (
    <section className="space-y-4">
      <div className="flex bg-cardBg p-1 rounded-xl border border-gray-800">
        <button
          onClick={() => trocarAbaInterna('feed')}
          className={`flex-1 py-2.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ${
            abaAtiva === 'feed'
              ? 'bg-brand text-black shadow-lg'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Heart className="icone" fill="currentColor" aria-hidden="true" /> Feed
        </button>

        <button
          onClick={() => trocarAbaInterna('amigos')}
          className={`flex-1 py-2.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ${
            abaAtiva === 'amigos'
              ? 'bg-brand text-black shadow-lg'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <Users className="icone" aria-hidden="true" /> Amigos
          {(solicitacoesRecebidas.length > 0) && (
            <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.2 rounded-full">
              {solicitacoesRecebidas.length}
            </span>
          )}
        </button>

        <button
          onClick={() => trocarAbaInterna('chats')}
          className={`flex-1 py-2.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ${
            abaAtiva === 'chats'
              ? 'bg-brand text-black shadow-lg'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          <MessagesSquare className="icone" aria-hidden="true" /> Mensagens
          {(notificacoesMensagem.length > 0) && (
            <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.2 rounded-full">
              {notificacoesMensagem.length}
            </span>
          )}
        </button>
      </div>

      {abaAtiva === 'feed' && (
        <div className="space-y-4">
          {carregandoAmigos ? (
            <p className="text-xs text-gray-500 italic">Carregando feed...</p>
          ) : (
            <FeedAmigos
              amigos={amigosDetalhes}
              meuUid={user?.uid}
              meuNickname={usuarioDados?.nickname}
              meuDados={usuarioDados}
              onNavigate={onNavigate}
              onConvidar={() => onNavigate && onNavigate('convite')}
              onVerAmigos={() => trocarAbaInterna('amigos')}
            />
          )}
        </div>
      )}

      {abaAtiva === 'amigos' && (
        <div className="space-y-4">
          <button
            onClick={() => onNavigate && onNavigate('convite')}
            className="w-full bg-brand/10 border border-brand text-brand font-bold p-3 rounded-xl text-xs flex items-center justify-center gap-2 hover:bg-brand hover:text-black transition-all"
          >
            <UserPlus className="icone" aria-hidden="true" /> Convidar amigos — ganhe 100 moedas por indicação
          </button>

          <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
            <h3 className="font-bold text-white text-xs">Pesquisar e Adicionar Usuários</h3>
            <div className="relative">
              <input
                id="busca-amigos"
                type="text"
                placeholder="Pesquisar por nome ou @nickname..."
                value={nickBusca}
                onChange={(e) => {
                  setNickBusca(e.target.value)
                  // Limpa os resultados ao apagar a busca (evento, não efeito)
                  if (e.target.value.trim() === '') setTodosUsuarios([])
                }}
                className="w-full bg-gray-900 border border-gray-700 p-2.5 pl-8 rounded-lg text-xs text-white focus:outline-none focus:border-brand"
              />
              <Search className="icone absolute left-3 top-3 text-gray-500 text-xs" aria-hidden="true" />
            </div>

            {nickBusca.trim() !== '' && (
              <div className="space-y-2 mt-2 max-h-48 overflow-y-auto">
                {usuariosFiltrados.length === 0 ? (
                  <p className="text-xs text-gray-500 italic text-center py-2">Nenhum usuário encontrado.</p>
                ) : (
                  usuariosFiltrados.map((u) => {
                    const jaEhAmigo = meusAmigosUids.includes(u.id)
                    const jaEnviou = idsComSolicitacaoEnviada.includes(u.id)
                    return (
                      <div key={u.id} className="flex items-center justify-between bg-gray-900/80 p-2.5 rounded-lg border border-gray-800">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 bg-gray-800 rounded-full flex items-center justify-center font-bold text-brand text-[10px]">
                            {nomeExibicao(u)[0].toUpperCase()}
                          </div>
                          <div>
                            <p className="text-xs font-bold" style={corNickname(u) ? { color: corNickname(u) } : { color: '#fff' }}>@{nomeExibicao(u)}</p>
                            <p className="text-[10px] text-gray-400">Lvl {calcularProgressoRPG(u.xp || 0).nivel}</p>
                          </div>
                        </div>

                        <button
                          onClick={() => handleEnviarSolicitacaoPorAlvo(u.id)}
                          disabled={jaEhAmigo || jaEnviou || loading}
                          className={`text-[11px] font-bold px-3 py-1 rounded-lg ${
                            jaEhAmigo 
                              ? 'bg-gray-800 text-gray-500 cursor-not-allowed' 
                              : jaEnviou
                              ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 cursor-not-allowed'
                              : 'bg-brand text-black hover:opacity-90'
                          }`}
                        >
                          {jaEhAmigo ? 'Amigo' : jaEnviou ? 'Pendente' : 'Adicionar'}
                        </button>
                      </div>
                    )
                  })
                )}
              </div>
            )}
          </div>

          {/* QR Code para adicionar amigos */}
          <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
            <h3 className="font-bold text-white text-xs flex items-center gap-2">
              <QrCode className="w-4 h-4 text-brand" /> Adicionar por QR Code
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleMostrarMeuQr}
                disabled={carregandoQr}
                className="flex items-center justify-center gap-2 bg-gray-900 border border-gray-700 rounded-lg p-3 text-xs font-bold text-gray-200 hover:border-brand transition-colors disabled:opacity-50"
              >
                <QrCode className="w-4 h-4 text-brand" />
                {carregandoQr ? 'Gerando...' : 'Meu QR Code'}
              </button>
              <button
                onClick={() => { setErroCamera(''); setMostrarMeuQr(false); setLendoQr(true) }}
                className="flex items-center justify-center gap-2 bg-brand text-black rounded-lg p-3 text-xs font-bold hover:opacity-90 transition-opacity"
              >
                <ScanLine className="w-4 h-4" /> Ler QR Code
              </button>
            </div>

            {mostrarMeuQr && qrDataUrl && (
              <div className="flex flex-col items-center gap-2 pt-1">
                <div className="bg-white p-3 rounded-xl">
                  <img src={qrDataUrl} alt="QR Code do seu nickname" className="w-44 h-44" />
                </div>
                <p className="text-xs text-gray-400 text-center">Mostre para um amigo escanear e te adicionar</p>
                <p className="text-xs font-bold text-brand">@{usuarioDados?.nickname}</p>
                <button
                  onClick={handleCopiarNickname}
                  className="flex items-center gap-1.5 bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-[11px] font-bold text-gray-200 hover:border-brand transition-colors"
                >
                  {copiado ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiado ? 'Copiado!' : 'Copiar nickname'}
                </button>
              </div>
            )}

            {lendoQr && (
              <div className="space-y-2 pt-1">
                <div id="qr-reader" className="w-full rounded-xl overflow-hidden bg-black"></div>
                <p className="text-[11px] text-gray-400 text-center">Aponte a câmera para o QR Code do seu amigo</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => inputFotoQrRef.current?.click()}
                    className="flex items-center justify-center gap-1.5 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-[11px] font-bold text-gray-200 hover:border-brand transition-colors"
                  >
                    <Image className="w-3.5 h-3.5" /> Foto da galeria
                  </button>
                  <button
                    onClick={() => setLendoQr(false)}
                    className="flex items-center justify-center gap-1.5 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-[11px] font-bold text-gray-300 hover:text-white transition-colors"
                  >
                    <X className="w-3.5 h-3.5" /> Cancelar leitura
                  </button>
                </div>
                <input
                  ref={inputFotoQrRef}
                  type="file"
                  accept="image/*"
                  onChange={handleEscolherFotoQr}
                  className="hidden"
                />
              </div>
            )}

            {erroCamera && (
              <p className="text-[11px] text-red-400">{erroCamera}</p>
            )}

            {/* Fallback sem câmera: digitar o nickname */}
            <div className="pt-2 border-t border-gray-800">
              <p className="text-[11px] text-gray-400 mb-2">Sem câmera? Digite o nickname do amigo:</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="@nickname"
                  value={nickManual}
                  onChange={(e) => setNickManual(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleBuscarNickManual() }}
                  className="flex-1 bg-gray-900 border border-gray-700 px-3 py-2 rounded-lg text-xs text-white focus:outline-none focus:border-brand"
                />
                <button
                  onClick={handleBuscarNickManual}
                  className="bg-gray-800 text-gray-200 border border-gray-700 font-bold px-4 py-2 rounded-lg text-xs hover:text-white transition-colors"
                >
                  Buscar
                </button>
              </div>
            </div>
          </div>

          {solicitacoesRecebidas.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-bold text-brand text-xs flex items-center gap-1">
                <UserPlus className="icone" aria-hidden="true" /> Solicitações Recebidas ({solicitacoesRecebidas.length})
              </h3>
              <div className="space-y-2">
                {solicitacoesRecebidas.map((solic) => (
                  <div key={solic.id} className="flex items-center justify-between bg-cardBg p-3 rounded-xl border border-gray-800">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate" style={corNickname(solic.usuarioRelacionado) ? { color: corNickname(solic.usuarioRelacionado) } : { color: '#fff' }}>@{nomeExibicao(solic.usuarioRelacionado)}</p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => handleAceitarSolicitacao(solic)} className="bg-brand text-black font-bold text-[11px] px-3 py-1 rounded-lg hover:opacity-90 whitespace-nowrap shrink-0">
                        Aceitar
                      </button>
                      <button onClick={() => handleRemoverSolicitacao(solic.id)} className="bg-gray-800 text-gray-400 font-bold text-[11px] px-2.5 py-1 rounded-lg border border-gray-700 hover:text-white whitespace-nowrap shrink-0">
                        Recusar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {solicitacoesEnviadas.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-bold text-yellow-400 text-xs flex items-center gap-1">
                <Send className="icone" aria-hidden="true" /> Solicitações Enviadas ({solicitacoesEnviadas.length})
              </h3>
              <div className="space-y-2">
                {solicitacoesEnviadas.map((solic) => (
                  <div key={solic.id} className="flex items-center justify-between bg-cardBg p-3 rounded-xl border border-gray-800">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate" style={corNickname(solic.usuarioRelacionado) ? { color: corNickname(solic.usuarioRelacionado) } : { color: '#fff' }}>@{nomeExibicao(solic.usuarioRelacionado)}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-semibold bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0">Pendente</span>
                      <button onClick={() => handleRemoverSolicitacao(solic.id)} className="bg-gray-800 text-gray-400 font-bold text-[11px] px-2 py-1 rounded-lg border border-gray-700 hover:text-red-400 shrink-0">
                        <X className="icone" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-300 text-xs">Sua Lista de Amigos</h3>
              <button
                onClick={() => onNavigate('duelos')}
                className="text-[11px] font-bold text-brand flex items-center gap-1 hover:underline"
              >
                <HandFist className="icone" aria-hidden="true" /> Meus duelos
              </button>
            </div>
            {carregandoAmigos ? (
              <p className="text-xs text-gray-500 italic">Carregando amigos...</p>
            ) : amigosDetalhes.length === 0 ? (
              <EstadoVazio
                icone="users"
                titulo="Você ainda não tem amigos adicionados."
                texto="Procure pelo @nickname ou leia o QR Code de um amigo aqui em cima. Com amigos, você disputa o ranking, duelos e o feed de check-ins."
                acaoLabel="Procurar amigos"
                onAcao={() => {
                  const campo = document.getElementById('busca-amigos')
                  campo?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                  campo?.focus()
                }}
              />
            ) : (
              <div className="space-y-2">
                {amigosDetalhes.map((amigo) => (
                  <div key={amigo.id} className="flex items-center justify-between bg-cardBg p-3 rounded-xl border border-gray-800">
                    {/* Tocar no nome/avatar abre o perfil público (só leitura) */}
                    <div
                      onClick={() => onNavigate && onNavigate('perfil-publico', { id: amigo.id, origem: 'amigos' })}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' && onNavigate) onNavigate('perfil-publico', { id: amigo.id, origem: 'amigos' }) }}
                      title="Ver perfil"
                      className="flex items-center gap-3 cursor-pointer rounded-lg hover:opacity-80 transition-opacity min-w-0 flex-1"
                    >
                      <div className="w-9 h-9 shrink-0 bg-gray-800 rounded-full flex items-center justify-center font-bold text-brand border border-gray-700">
                        {nomeExibicao(amigo)[0].toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate" style={corNickname(amigo) ? { color: corNickname(amigo) } : { color: '#fff' }}>@{nomeExibicao(amigo)}</p>
                        <p className="text-[10px] text-gray-400">Lvl {calcularProgressoRPG(amigo.xp || 0).nivel}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setAmigoParaDesafiar(amigo)}
                        disabled={duelosAtivosUids.has(amigo.id) || desafiandoUid === amigo.id}
                        className={`font-bold text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 border whitespace-nowrap shrink-0 ${
                          duelosAtivosUids.has(amigo.id)
                            ? 'bg-gray-800 text-gray-500 border-gray-700 cursor-not-allowed'
                            : 'bg-red-500/20 text-red-400 border-red-500/40 hover:bg-red-500/30'
                        }`}
                      >
                        <HandFist className="icone" aria-hidden="true" />
                        {desafiandoUid === amigo.id ? 'Enviando...' : duelosAtivosUids.has(amigo.id) ? 'Duelo ativo' : 'Desafiar'}
                      </button>
                      <button onClick={() => handleAbrirChatComAmigo(amigo)} className="bg-brand/20 text-brand border border-brand/40 font-bold text-xs px-3 py-1.5 rounded-lg hover:bg-brand/30 flex items-center gap-1 whitespace-nowrap shrink-0">
                        <MessageCircle className="icone" aria-hidden="true" /> Chat
                      </button>
                      <button onClick={() => handleExcluirAmigo(amigo.id, nomeExibicao(amigo))} className="bg-red-500/10 text-red-400 border border-red-500/20 p-2 rounded-lg hover:bg-red-500/20 text-xs shrink-0">
                        <Trash2 className="icone" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {abaAtiva === 'chats' && (
        <div className="space-y-3">
          <h3 className="font-bold text-gray-300 text-xs">Suas Conversas Ativas</h3>
          {carregandoAmigos ? (
            <p className="text-xs text-gray-500 italic">Carregando conversas...</p>
          ) : amigosDetalhes.length === 0 ? (
            <EstadoVazio
              icone="message-circle"
              titulo="Nenhuma conversa ainda."
              texto="Adicione amigos primeiro — depois é só tocar num amigo para conversar aqui."
              acaoLabel="Adicionar amigos"
              onAcao={() => trocarAbaInterna('amigos')}
            />
          ) : conversasVisiveis.length === 0 ? (
            <EstadoVazio
              icone="message-circle"
              titulo="Nenhuma conversa ativa."
              texto="Toque num amigo para começar uma conversa. Conversas apagadas voltam a aparecer quando chegar uma mensagem nova."
              acaoLabel="Ver amigos"
              onAcao={() => trocarAbaInterna('amigos')}
            />
          ) : (
            <div className="space-y-2">
              {conversasVisiveis.map((amigo) => (
                <div key={amigo.id} onClick={() => handleAbrirChatComAmigo(amigo)} className="flex items-center justify-between bg-cardBg p-3 rounded-xl border border-gray-800 hover:border-brand/40 cursor-pointer transition-all">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 shrink-0 bg-gray-800 rounded-full flex items-center justify-center font-bold text-brand border border-gray-700">
                      {nomeExibicao(amigo)[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate" style={corNickname(amigo) ? { color: corNickname(amigo) } : { color: '#fff' }}>@{nomeExibicao(amigo)}</p>
                      <p className="text-[10px] text-gray-400">Clique para abrir a conversa</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleApagarConversa(amigo) }}
                      title="Apagar conversa só para mim"
                      className="text-red-400/70 hover:text-red-400 text-xs p-2"
                    >
                      <Trash2 className="icone" aria-hidden="true" />
                    </button>
                    <ChevronRight className="icone text-xs text-gray-500" aria-hidden="true" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pop-up de benefícios antes de enviar o desafio de duelo */}
      <ModalDesafiarDuelo
        amigo={amigoParaDesafiar}
        enviando={Boolean(amigoParaDesafiar) && desafiandoUid === amigoParaDesafiar.id}
        onDesafiar={() => amigoParaDesafiar && handleDesafiarAmigo(amigoParaDesafiar)}
        onCancelar={() => setAmigoParaDesafiar(null)}
      />
    </section>
  )
}
