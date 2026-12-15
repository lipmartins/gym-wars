import React, { useEffect, useState, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Avatar from '../components/Avatar'
import Modal from '../components/Modal'
import EstadoVazio from '../components/EstadoVazio'
import { calcularProgressoRPG, todayISO, todayDiaKey, METAS, DIAS_SEMANA_NOMES, CHECKIN_XP } from '../lib/constants'
import { nomeExibicao } from '../utils/firestoreHelpers'
import { buscarResumosPorListaIds } from '../utils/resumoPerfil'
import { corNickname, itemEquipadoPorTipo, bannerEquipado, estiloFundoBanner, sabadoSP } from '../utils/loja'
// utils/photoStorage, utils/xp, utils/desafios e utils/convites NÃO são
// importados aqui de propósito: só rodam em ação do usuário (enviar a
// foto, executar o check-in, registrar no desafio, avisar o indicador,
// preparar a foto do compartilhamento) — entram por import dinâmico
// dentro dessas ações, fora do bundle de abertura. O toque no botão de
// check-in pré-carrega os módulos em segundo plano (ver
// handleIniciarCheckin), então a confirmação não espera a rede.
import { obterPosicaoAtual, calcularDistanciaM, raioEfetivoM, RAIO_VERIFICACAO_PADRAO_M } from '../utils/localizacao'
import { atualizarDadosPrivados } from '../utils/perfilPrivado'
import { isMetaConcluida } from '../utils/metasEstado'
import { collection, query, where, getDocs, addDoc, serverTimestamp, deleteField } from 'firebase/firestore'
import { db } from '../firebase'
import { Brain, Camera, Check, Coins, Dumbbell, Flame, HeartPulse, Info, ListChecks, LoaderCircle, LocateFixed, Lock, MapPin, Share2, ShieldHalf, SwitchCamera, Target, Trash2, Trophy, X } from 'lucide-react'

// Ranking da Home em memória entre visitas à aba: voltar para a Home
// mostra a lista anterior na hora e atualiza atrás.
let cacheRankingHome = { chave: '', lista: [] }

export default function HomeScreen({ onNavigate }) {
  const { usuarioDados, user } = useAuth()
  const toast = useToast()
  const [ranking, setRanking] = useState(() => cacheRankingHome.lista)
  const rankingRef = useRef([])
  useEffect(() => { rankingRef.current = ranking }, [ranking])
  const [carregandoRanking, setCarregandoRanking] = useState(() => cacheRankingHome.lista.length === 0)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef(null)
  // Trava local contra toque duplo no check-in (a trava definitiva é a
  // transação no Firestore, em executarCheckinDiario).
  const checkinEmAndamentoRef = useRef(false)

  // Compartilhar check-in nos grupos
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [grupos, setGrupos] = useState([])
  const [carregandoGrupos, setCarregandoGrupos] = useState(false)
  const [gruposSelecionados, setGruposSelecionados] = useState([])
  const [compartilhando, setCompartilhando] = useState(false)
  const [fotoCheckinURL, setFotoCheckinURL] = useState(null)

  // Prévia do check-in: a foto só é enviada depois que o usuário
  // confirma na prévia — o bloqueio de 1 check-in/dia só vale a partir
  // da confirmação, não da escolha da foto.
  const [fotoPreviaUrl, setFotoPreviaUrl] = useState(null)
  const fotoPreviaArquivoRef = useRef(null)

  // Erro da localização do check-in (ex.: permissão negada): NÃO é
  // avisado enquanto o seletor de foto está aberto — o aviso só aparece
  // depois que a foto é enviada, junto ao resultado do check-in.
  const localizacaoErroRef = useRef(null)

  // Check-in com localização (item 3, 4ª rodada)
  // Posição capturada antes de abrir o seletor de foto; fica num ref para
  // não re-renderizar a tela e é limpa ao fim de cada tentativa de check-in.
  const posicaoCheckinRef = useRef(null)
  // Promise da localização em andamento (para o check-in esperar por ela
  // no máximo alguns segundos, sem travar a foto).
  const posicaoPromiseRef = useRef(null)
  const [obtendoLocalizacao, setObtendoLocalizacao] = useState(false)
  // Modal "Minha Academia"
  const [academiaModalOpen, setAcademiaModalOpen] = useState(false)
  const [nomeAcademia, setNomeAcademia] = useState('')
  const [posicaoAcademia, setPosicaoAcademia] = useState(null)
  const [capturandoLocalizacao, setCapturandoLocalizacao] = useState(false)
  const [salvandoAcademia, setSalvandoAcademia] = useState(false)

  const hojeStr = todayISO() // Formato YYYY-MM-DD
  // Derivado do perfil: verdadeiro quando o último check-in foi hoje.
  // (Antes era estado + efeito; o snapshot do Firestore atualiza sozinho.)
  const checkinFeitoHoje = usuarioDados?.dataUltimoCheckin === hojeStr
  // Selo de verificação: só vale o check-in de hoje (o campo fica no perfil
  // até o próximo check-in, por isso a data é conferida).
  const checkinHojeVerificado =
    checkinFeitoHoje &&
    usuarioDados?.ultimoCheckinLocalizacao?.verificada === true &&
    usuarioDados?.ultimoCheckinLocalizacao?.data === hojeStr
  const academia = usuarioDados?.academia || null

  const rpg = calcularProgressoRPG(usuarioDados?.xp || 0)

  // Banner equipado da Loja (faixa no topo do card principal).
  const banner = bannerEquipado(usuarioDados)

  // Itens equipados da Loja no card principal — IGUAIS aos do Perfil:
  // sem isso, o nick dourado e o título comprado só apareciam no
  // Perfil e a Home continuava com nick branco e título do nível.
  const tituloEquipado = itemEquipadoPorTipo(usuarioDados, 'titulo')
  const tituloExibido = tituloEquipado ? tituloEquipado.nome : rpg.titulo
  const temaEquipado = itemEquipadoPorTipo(usuarioDados, 'tema')
  const corTitulo = tituloEquipado ? tituloEquipado.cor : (temaEquipado ? temaEquipado.cor : null)
  const molduraEquipada = itemEquipadoPorTipo(usuarioDados, 'moldura')
  const corNick = corNickname(usuarioDados)

  // 2. Ranking da Home: SÓ o usuário + amigos (nunca todos os cadastrados).
  // A lista de amigos está em usuarioDados.amigos (uids); o ranking é
  // ordenado por xpTemporada, igual à aba "Amigos" da tela de Ranking.
  // (Antes era carregarRanking(), o ranking global de todos os usuários.)
  useEffect(() => {
    let cancelado = false
    async function carregarRankingAmigos() {
      // Só mostra "carregando" na primeira vez: recarregar por cima de
      // um ranking já exibido fazia a lista piscar a cada snapshot do
      // perfil (usuarioDados.amigos muda de identidade a cada update).
      if (rankingRef.current.length === 0) setCarregandoRanking(true)
      try {
        const uids = [...new Set([user?.uid, ...(usuarioDados?.amigos || [])].filter(Boolean))]
        const chave = uids.join(',')
        if (cacheRankingHome.chave === chave && cacheRankingHome.lista.length > 0) {
          setRanking(cacheRankingHome.lista)
          setCarregandoRanking(false)
        }
        const usuarios = await buscarResumosPorListaIds(uids, (doCache) => {
          if (!cancelado && doCache.length > 0) {
            setRanking([...doCache].sort((a, b) => (b.xpTemporada || 0) - (a.xpTemporada || 0)))
            setCarregandoRanking(false)
          }
        })
        if (cancelado) return
        usuarios.sort((a, b) => (b.xpTemporada || 0) - (a.xpTemporada || 0))
        cacheRankingHome = { chave, lista: usuarios }
        setRanking(usuarios)
      } catch {
        if (!cancelado) setRanking([])
      } finally {
        if (!cancelado) setCarregandoRanking(false)
      }
    }
    carregarRankingAmigos()
    return () => { cancelado = true }
    // Serializado: `usuarioDados.amigos` muda de identidade a cada
    // snapshot do perfil e refazia a busca dos amigos sem parar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, JSON.stringify(usuarioDados?.amigos || [])])

  // Reordena o ranking localmente quando o XP da temporada do usuário
  // muda (ex.: ganhou XP no check-in): sem refazer a busca no
  // Firestore — o ranking exibido é só o slice(0, 5) e o XP dos amigos
  // só muda na próxima busca. Antes, xpTemporada estava nas
  // dependências do efeito acima e cada ganho de XP refazia a busca.
  useEffect(() => {
    if (!user?.uid) return
    setRanking((atuais) => {
      if (atuais.length === 0) return atuais
      const atualizados = atuais.map((u) =>
        u.id === user.uid ? { ...u, xpTemporada: usuarioDados?.xpTemporada || 0 } : u
      )
      atualizados.sort((a, b) => (b.xpTemporada || 0) - (a.xpTemporada || 0))
      return atualizados
    })
  }, [user?.uid, usuarioDados?.xpTemporada])

  // 3. Extração Inteligente do Treino do Dia
  const treinoHoje = () => {
    const hojeChave = todayDiaKey() // ex: 'segunda'
    const fonteTreino = usuarioDados?.treinoMensal || usuarioDados?.treinoAtual || usuarioDados?.treino || {}

    if (typeof fonteTreino !== 'object' || !fonteTreino) return []

    let lista = fonteTreino[hojeChave]
    if (!lista) {
      const chaveCurta = hojeChave.substring(0, 3) // 'seg'
      const chaveExtensa = Object.keys(fonteTreino).find(k => k.toLowerCase().startsWith(chaveCurta))
      if (chaveExtensa) lista = fonteTreino[chaveExtensa]
    }

    if (Array.isArray(lista)) {
      return lista.map(item => {
        if (typeof item === 'string') return item
        if (typeof item === 'object' && item !== null) {
          return `${item.nome || 'Exercício'} ${item.series ? `(${item.series}x${item.repeticoes || ''})` : ''}`
        }
        return String(item)
      })
    }

    return []
  }

  // Antes de abrir o seletor de foto, tenta obter a localização do aparelho
  // para verificar o check-in na academia. Se a permissão for negada ou a
  // posição não estiver disponível, avisa com um toast informativo e o
  // check-in continua funcionando normalmente (sem verificação).
  //
  // O seletor de foto TEM QUE abrir dentro do gesto do toque: se a
  // localização for pedida antes (await), o navegador perde o gesto e o
  // clique programático no input é ignorado — o botão só mostrava o aviso
  // de localização e o fluxo parava aí, sem nunca pedir a foto. Por isso
  // o input abre PRIMEIRO, de forma síncrona, e a localização é buscada
  // em paralelo, sem bloquear a foto.
  const handleIniciarCheckin = async () => {
    if (checkinFeitoHoje || uploading || fotoPreviaUrl) return
    fileInputRef.current?.click()
    // Pré-carga em segundo plano dos módulos do check-in (fora do
    // bundle de abertura): enquanto a pessoa escolhe a foto, eles
    // baixam — confirmar não espera a rede. Falha aqui é ignorada: a
    // confirmação tenta de novo e trata o erro como erro de envio.
    import('../utils/photoStorage').catch(() => {})
    import('../utils/xp').catch(() => {})
    import('../utils/desafios').catch(() => {})
    import('../utils/convites').catch(() => {})
    setObtendoLocalizacao(true)
    const promise = obterPosicaoAtual()
    posicaoPromiseRef.current = promise
    const pos = await promise
    posicaoCheckinRef.current = pos.erro ? null : pos
    // O erro de localização NÃO é avisado aqui: o seletor de foto está
    // aberto e o toast sumiria antes do usuário ver. Ele fica guardado
    // e só é mostrado depois que a foto é enviada, junto ao resultado
    // do check-in (ver handleConfirmarCheckin).
    localizacaoErroRef.current = pos.erro || null
    setObtendoLocalizacao(false)
  }

  // "Minha Academia": abre o modal com os dados já cadastrados (se houver).
  const abrirModalAcademia = () => {
    setNomeAcademia(academia?.nome || '')
    setPosicaoAcademia(
      typeof academia?.lat === 'number' && typeof academia?.lng === 'number'
        ? { lat: academia.lat, lng: academia.lng }
        : null
    )
    setAcademiaModalOpen(true)
  }

  // Captura a posição atual para cadastrar como localização da academia.
  const handleCapturarLocalizacaoAcademia = async () => {
    setCapturandoLocalizacao(true)
    const pos = await obterPosicaoAtual()
    setCapturandoLocalizacao(false)
    if (pos.erro) {
      toast.showToast(
        pos.erro === 'permissao_negada'
          ? 'Permita o acesso à localização para cadastrar sua academia.'
          : 'Não foi possível obter sua localização. Tente novamente.',
        'error'
      )
      return
    }
    setPosicaoAcademia(pos)
    toast.showToast('Localização capturada!', 'success')
  }

  // Salva a academia no documento PRIVADO do usuário
  // (users/{uid}/privado/dados — só o dono lê, AL-11): academia é
  // localização e não pode ficar no documento público. A leitura vem
  // de usuarioDados, que o AuthContext já mescla com o privado.
  const handleSalvarAcademia = async () => {
    if (!user?.uid) return
    const nome = nomeAcademia.trim()
    if (!nome) {
      toast.showToast('Informe o nome da sua academia.', 'error')
      return
    }
    if (!posicaoAcademia) {
      toast.showToast('Toque em "Usar minha localização atual" para registrar onde fica sua academia.', 'error')
      return
    }
    setSalvandoAcademia(true)
    try {
      const res = await atualizarDadosPrivados(user.uid, {
        academia: {
          nome,
          lat: posicaoAcademia.lat,
          lng: posicaoAcademia.lng,
          raioM: RAIO_VERIFICACAO_PADRAO_M,
        },
      })
      if (!res?.sucesso) throw new Error(res?.erro || 'Não foi possível salvar a academia.')
      setAcademiaModalOpen(false)
      toast.showToast(`Academia "${nome}" cadastrada! O check-in será verificado num raio de ${RAIO_VERIFICACAO_PADRAO_M} m.`, 'success')
    } catch (err) {
      console.error('Erro ao salvar academia:', err)
      toast.showToast('Erro ao salvar sua academia. Tente novamente.', 'error')
    } finally {
      setSalvandoAcademia(false)
    }
  }

  // Remove a academia cadastrada (o check-in volta a ser sem verificação).
  const handleRemoverAcademia = async () => {
    if (!user?.uid) return
    setSalvandoAcademia(true)
    try {
      // AL-11: a academia vive no documento privado; remover apaga o campo (deleteField)
      // lá (o documento privado em si nunca é apagado pelo cliente).
      const res = await atualizarDadosPrivados(user.uid, { academia: deleteField() })
      if (!res?.sucesso) throw new Error(res?.erro || 'Não foi possível remover a academia.')
      setPosicaoAcademia(null)
      setNomeAcademia('')
      setAcademiaModalOpen(false)
      toast.showToast('Academia removida.', 'info')
    } catch (err) {
      console.error('Erro ao remover academia:', err)
      toast.showToast('Erro ao remover a academia. Tente novamente.', 'error')
    } finally {
      setSalvandoAcademia(false)
    }
  }

  // Escolher a foto do check-in: só mostra a prévia — nada é enviado
  // ainda. O bloqueio de 1 check-in/dia só vale após a confirmação
  // (handleConfirmarCheckin), não aqui.
  const handleSelecionarFoto = (e) => {
    const file = e.target.files?.[0]
    if (!file || !user?.uid) return
    if (fotoPreviaUrl) URL.revokeObjectURL(fotoPreviaUrl)
    fotoPreviaArquivoRef.current = file
    setFotoPreviaUrl(URL.createObjectURL(file))
  }

  // Descarta a foto da prévia e volta ao botão de check-in.
  const handleDescartarFoto = () => {
    if (fotoPreviaUrl) URL.revokeObjectURL(fotoPreviaUrl)
    fotoPreviaArquivoRef.current = null
    setFotoPreviaUrl(null)
    localizacaoErroRef.current = null
    posicaoCheckinRef.current = null
    posicaoPromiseRef.current = null
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  // Mensagens amigáveis de validação da foto (tipo, tamanho, HEIC):
  // são mostradas como estão. Qualquer outro erro de envio (rede,
  // Storage, processamento) vira a mensagem genérica abaixo — nunca
  // o texto técnico do Firebase.
  const MENSAGENS_FOTO_AMIGAVEIS = [
    'Envie uma imagem',
    'A imagem é muito grande',
    'Não foi possível converter',
    'Não foi possível ler esta imagem',
  ]
  const erroEnvioFotoAmigavel = (err) => {
    const msg = err?.message || ''
    if (MENSAGENS_FOTO_AMIGAVEIS.some((m) => msg.startsWith(m))) return msg
    return 'Não foi possível enviar a foto. Verifique sua conexão e tente novamente.'
  }

  const handleConfirmarCheckin = async () => {
    const file = fotoPreviaArquivoRef.current
    if (!file || !user?.uid) return

    if (checkinFeitoHoje || usuarioDados?.dataUltimoCheckin === hojeStr) {
      toast.showToast('Você já fez o check-in de hoje! Volte amanhã.', 'error')
      handleDescartarFoto()
      return
    }

    // Trava local contra toque duplo (a trava definitiva é a transação).
    if (checkinEmAndamentoRef.current) return
    checkinEmAndamentoRef.current = true

    // A localização é só informativa: se ela ainda estiver sendo buscada
    // (o usuário escolheu a foto muito rápido), espera no máximo 3s por
    // ela e prossegue de qualquer jeito — nunca trava o check-in.
    if (posicaoPromiseRef.current) {
      await Promise.race([
        posicaoPromiseRef.current.catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ])
    }

    setUploading(true)
    try {
      const { uploadFotoUsuario } = await import('../utils/photoStorage')
      const url = await uploadFotoUsuario(user.uid, file, 'checkin')

      // Verificação de localização (item 3, 4ª rodada): calculada ANTES
      // do check-in e entregue a executarCheckinDiario, que grava
      // `ultimoCheckinLocalizacao` DENTRO da mesma transação, no
      // documento privado (AL-8/AL-11) — nunca mais num updateDoc
      // separado depois da transação. Se não há academia, posição ou
      // permissão, o check-in vale do mesmo jeito — só fica sem
      // verificação. O raio usado é limitado a 1.000 m (AL-8).
      const pos = posicaoCheckinRef.current
      let distanciaM = null
      let verificada = false
      if (academia && pos) {
        distanciaM = Math.round(calcularDistanciaM(pos.lat, pos.lng, academia.lat, academia.lng))
        verificada = distanciaM <= raioEfetivoM(academia)
      }
      const localizacaoCheckin =
        academia && pos
          ? { lat: pos.lat, lng: pos.lng, verificada, distanciaM, data: hojeStr }
          : pos
            ? { lat: pos.lat, lng: pos.lng, verificada: false, distanciaM: null, data: hojeStr }
            : null

      // Trava definitiva: transação no Firestore — lê o doc e aborta se já
      // houver check-in hoje (a guarda acima usa o estado local e pode
      // estar desatualizada, permitindo 2 check-ins no mesmo dia).
      // Convite (Função 4): captura o total de check-ins ANTES — se era 0,
      // este foi o PRIMEIRO check-in e o indicador é avisado.
      const checkinsAntes = usuarioDados?.checkinsTotal || 0
      const indicadoPor = usuarioDados?.indicadoPor || null
      const { executarCheckinDiario } = await import('../utils/xp')
      const res = await executarCheckinDiario(user.uid, url, localizacaoCheckin)
      if (!res.sucesso) {
        toast.showToast(
          res.jaFeitoHoje ? 'Você já fez o check-in de hoje! Volte amanhã.' : (res.erro || 'Erro ao processar o check-in.'),
          'error'
        )
        if (res.jaFeitoHoje) handleDescartarFoto()
        return
      }

      // Registra o check-in no desafio semanal (fire-and-forget, sem bloquear o toast)
      import('../utils/desafios')
        .then(({ registrarAcaoSemanal }) =>
          registrarAcaoSemanal(user.uid, { checkins: 1, xp: CHECKIN_XP })
        )
        .catch((err) =>
          console.error('Erro ao registrar check-in no desafio semanal:', err)
        )

      // Convite (Função 4): TERCEIRO check-in de quem foi indicado
      // (checkinsAntes == 2 — este é o 3º dia diferente) — é quando a
      // recompensa libera. Avisa o indicador (notificação com dedupe
      // por chaveUnica). Fire-and-forget: uma falha aqui nunca desfaz
      // o check-in.
      if (checkinsAntes === 2 && indicadoPor) {
        import('../utils/convites')
          .then(({ notificarIndicadorCheckinsCompletos }) =>
            notificarIndicadorCheckinsCompletos({
              uid: user.uid,
              nickname: nomeExibicao(usuarioDados),
              indicadoPor,
            })
          )
          .catch((err) => console.error('Erro ao notificar indicador:', err))
      }

      // O snapshot do Firestore atualiza usuarioDados e o check-in passa a aparecer como feito
      toast.showToast(
        verificada
          ? `Check-in verificado na academia! +${CHECKIN_XP} XP`
          : `Check-in feito sem localização verificada. +${CHECKIN_XP} XP`,
        'success'
      )

      // FUNC-2: o escudo salvou a sequência (havia um gap > 1 dia).
      if (res.escudoUsado) {
        toast.showToast('🛡️ Seu escudo salvou sua sequência!', 'success')
      }

      // Aviso de localização adiado: só agora, junto ao resultado do
      // check-in, e o selo do card indica que ficou "sem verificação".
      if (!verificada && localizacaoErroRef.current) {
        toast.showToast(
          localizacaoErroRef.current === 'permissao_negada'
            ? 'Localização não permitida — o check-in ficou sem verificação de academia.'
            : 'Não foi possível obter sua localização — o check-in ficou sem verificação de academia.',
          'info'
        )
      }

      // Guarda a foto para o compartilhamento — mas o modal NÃO abre
      // sozinho: o usuário abre quando quiser pelo botão no card do
      // check-in concluído (ver abrirModalCompartilhar).
      setFotoCheckinURL(url)
      handleDescartarFoto()
    } catch (err) {
      console.error("Erro no check-in:", err)
      // A prévia é mantida para o usuário tentar de novo sem escolher
      // a foto outra vez; só o erro vira mensagem amigável.
      toast.showToast(erroEnvioFotoAmigavel(err), 'error')
    } finally {
      checkinEmAndamentoRef.current = false
      setUploading(false)
      posicaoCheckinRef.current = null
      posicaoPromiseRef.current = null
      localizacaoErroRef.current = null
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // Abre o modal "Compartilhar check-in" SÓ quando o usuário toca no
  // botão do card do check-in concluído — nunca automaticamente após
  // o check-in. Carrega os grupos na hora de abrir.
  const abrirModalCompartilhar = async () => {
    if (!user?.uid || !fotoCheckinURL) return
    setGruposSelecionados([])
    setShareModalOpen(true)
    setCarregandoGrupos(true)
    try {
      const q = query(collection(db, 'grupos'), where('membros', 'array-contains', user.uid))
      const snap = await getDocs(q)
      setGrupos(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    } catch (err) {
      console.error('Erro ao carregar grupos:', err)
      setGrupos([])
    } finally {
      setCarregandoGrupos(false)
    }
  }

  const toggleGrupoSelecionado = (grupoId) => {
    setGruposSelecionados((atuais) =>
      atuais.includes(grupoId)
        ? atuais.filter((id) => id !== grupoId)
        : [...atuais, grupoId]
    )
  }

  const handleCompartilharCheckin = async () => {
    if (gruposSelecionados.length === 0 || !user?.uid) return
    setCompartilhando(true)
    try {
      const nome = nomeExibicao(usuarioDados)
      const exercicios = treinoHoje()
      let texto = `🏋️ ${nome} fez check-in na academia! +50 XP`
      if (exercicios.length > 0) {
        texto += ` • Treino de hoje: ${exercicios.join(', ')}`
      }

      // B-5: foto Base64 em mensagem de chat tem teto de 50 KB nas
      // regras — a foto do check-in (800px) costuma passar disso, então
      // ela é reduzida para o chat; se nem reduzida couber, o check-in
      // é compartilhado só com o texto (sem foto).
      // Import dinâmico com o mesmo contrato de prepararFotoParaChat
      // (nunca lança; null = compartilhar só o texto): se o módulo não
      // carregar, o compartilhamento segue sem a foto.
      const { prepararFotoParaChat } = await import('../utils/photoStorage').catch(() => ({
        prepararFotoParaChat: async () => null,
      }))
      const fotoParaChat = await prepararFotoParaChat(fotoCheckinURL)
      const mensagem = {
        senderId: user.uid,
        user: nome,
        texto,
        tipo: 'checkin',
        createdAt: serverTimestamp(),
      }
      if (fotoParaChat) mensagem.fotoURL = fotoParaChat

      await Promise.all(
        gruposSelecionados.map((grupoId) =>
          addDoc(collection(db, 'grupos', grupoId, 'mensagens'), mensagem)
        )
      )

      const total = gruposSelecionados.length
      setShareModalOpen(false)
      toast.showToast(`Check-in compartilhado em ${total} grupo${total > 1 ? 's' : ''}!`, 'success')
      if (fotoCheckinURL && !fotoParaChat) {
        toast.showToast('A foto era grande demais para o chat e não foi junto.', 'info')
      }
    } catch (err) {
      console.error('Erro ao compartilhar check-in:', err)
      setShareModalOpen(false)
      toast.showToast('Erro ao compartilhar o check-in nos grupos.', 'error')
    } finally {
      setCompartilhando(false)
    }
  }

  const listaMetas = Array.isArray(METAS) ? METAS : []
  const exerciciosHoje = treinoHoje()

  // Exclusivos de Sábado: card chamativo na Home SOMENTE no sábado
  // (horário de Brasília), com contagem até meia-noite. Nos outros
  // dias nada aparece — a Home fica limpa. O relógio atualiza a cada
  // minuto para o card entrar/sair sozinho na virada do dia.
  const [agoraSabado, setAgoraSabado] = useState(() => new Date())
  useEffect(() => {
    // Só atualiza o estado no sábado (contagem regressiva) ou na
    // virada para/de sábado (card entra/sai sozinho): nos outros dias
    // o relógio não re-renderiza a Home inteira a cada minuto.
    const t = setInterval(() => {
      setAgoraSabado((anterior) => {
        const agora = new Date()
        return sabadoSP(agora).ehSabado || sabadoSP(anterior).ehSabado ? agora : anterior
      })
    }, 60000)
    return () => clearInterval(t)
  }, [])
  const exclusivos = sabadoSP(agoraSabado)
  const tempoAteFimDoSabado = () => {
    const h = Math.floor(exclusivos.msAteMeiaNoite / 3600000)
    const m = Math.floor((exclusivos.msAteMeiaNoite % 3600000) / 60000)
    return `${h}h ${m}min`
  }

  // Enquanto o perfil real não chegou, mostra carregamento em vez de
  // renderizar os valores padrão ("Atleta", "Saúde", "Novato", 0 XP) — eles
  // piscavam na tela a cada abertura do app antes do snapshot chegar.
  if (!usuarioDados) {
    return (
      <section className="space-y-5 fade-in">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
          <p className="text-sm text-gray-400 text-center py-8 animate-pulse">A carregar seu perfil...</p>
        </div>
      </section>
    )
  }

  return (
    <section className="space-y-5 fade-in">
      {/* Card principal do usuário — banner equipado como fundo, por baixo
          do conteúdo (nome, XP, atributos), com véu escuro para o texto
          continuar legível. Sem banner, o card fica como antes. */}
      <div className="relative rounded-xl border border-gray-800 overflow-hidden" style={estiloFundoBanner(banner)}>
        {/* Véu escuro sobre o banner de fundo: a imagem fica visível por
            baixo do conteúdo, mas o texto continua legível. */}
        <div aria-hidden="true" className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(13,14,21,0.45) 0%, rgba(13,14,21,0.72) 100%)' }} />
        <div className="relative p-4 space-y-3">
        <div className="flex items-center gap-3">
          <Avatar photoURL={usuarioDados?.photoURL} nome={nomeExibicao(usuarioDados)} size="md" frame={molduraEquipada} />
          <div className="flex-1">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="font-bold text-base" style={corNick ? { color: corNick } : { color: '#fff' }}>{nomeExibicao(usuarioDados)}</h2>
                <span className={`text-xs font-semibold ${corTitulo ? '' : 'text-brand'}`} style={corTitulo ? { color: corTitulo } : undefined}>{tituloExibido}</span>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-orange-400 block">
                  <Flame className="icone" aria-hidden="true" /> {usuarioDados?.streak || 0} {(usuarioDados?.streak || 0) === 1 ? 'dia' : 'dias'}
                </span>
                <span className="text-[11px] font-bold text-yellow-400 block">
                  <Coins className="icone" aria-hidden="true" /> {usuarioDados?.moedas || 0} {(usuarioDados?.moedas || 0) === 1 ? 'moeda' : 'moedas'}
                </span>
                {(usuarioDados?.escudos || 0) > 0 && (
                  <span className="text-[11px] font-bold text-sky-400 block">
                    <ShieldHalf className="icone" aria-hidden="true" /> {usuarioDados.escudos} {usuarioDados.escudos === 1 ? 'escudo' : 'escudos'}
                  </span>
                )}
                <span className="text-[10px] text-gray-500">Sequência Atual</span>
              </div>
            </div>

            <div className="mt-2">
              <div className="flex justify-between text-[10px] text-gray-400 mb-1">
                <span>Nível {rpg.nivel}</span>
                <span>{rpg.xpAtualNivel || 0}/{rpg.xpNecessarioNivel || 100} XP</span>
              </div>
              <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden">
                <div className="bg-brand h-full transition-all duration-500" style={{ width: `${Math.min(100, rpg.pctNivel || 0)}%` }}></div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-800/80 text-center text-xs">
          <div className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
            <span className="text-red-400 font-bold block">
              <Dumbbell className="icone" aria-hidden="true" /> {usuarioDados?.forca || 0}
            </span>
            <span className="text-[9px] text-gray-500 uppercase">Força</span>
          </div>
          <div className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
            <span className="text-blue-400 font-bold block">
              <HeartPulse className="icone" aria-hidden="true" /> {usuarioDados?.resistencia || 0}
            </span>
            <span className="text-[9px] text-gray-500 uppercase">Resistência</span>
          </div>
          <div className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
            <span className="text-purple-400 font-bold block">
              <Brain className="icone" aria-hidden="true" /> {usuarioDados?.disciplina || 0}
            </span>
            <span className="text-[9px] text-gray-500 uppercase">Disciplina</span>
          </div>
        </div>
        </div>
      </div>

      {/* Exclusivos de Sábado — só no sábado (ver sabadoSP acima).
          Toque leva direto à Loja, onde a vitrine fica no topo. */}
      {exclusivos.ehSabado && (
        <button
          type="button"
          onClick={() => onNavigate && onNavigate('loja')}
          className="w-full text-left rounded-xl border border-amber-400/70 p-4 space-y-1 transition-opacity hover:opacity-90"
          style={{ background: 'linear-gradient(135deg, #451a03 0%, #92400e 55%, #f59e0b 130%)' }}
        >
          <span className="flex items-center justify-between gap-3">
            <span className="font-bold text-white text-sm">
              🔥 Exclusivos de Sábado — só hoje!
            </span>
            <span className="text-[11px] font-bold text-amber-200 whitespace-nowrap">
              Termina em {tempoAteFimDoSabado()}
            </span>
          </span>
          <span className="block text-xs text-amber-100/90">
            12 itens novos na loja, só até meia-noite. Quem compra fica com o
            item para sempre. Toque para ver.
          </span>
        </button>
      )}

      {/* Check-in Diário */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-brand uppercase tracking-wider">Check-in de Treino</span>
          <span className="text-xs text-gray-400 capitalize">{DIAS_SEMANA_NOMES[todayDiaKey()]}</span>
        </div>
        <input type="file" ref={fileInputRef} accept="image/*" className="hidden" onChange={handleSelecionarFoto} />

        {/* Prévia da foto: nada é enviado antes de confirmar — o check-in
            (e o bloqueio de 1/dia) só vale após "Usar esta foto". */}
        {fotoPreviaUrl && !checkinFeitoHoje && (
          <div className="space-y-2">
            <img src={fotoPreviaUrl} alt="Prévia da foto do check-in" className="w-full rounded-lg border border-gray-700 object-cover max-h-64" />
            <div className="flex gap-2">
              <button
                onClick={handleConfirmarCheckin}
                disabled={uploading}
                className="flex-1 bg-brand text-black font-bold p-3 rounded-lg text-sm hover:opacity-90 transition-all disabled:opacity-50 cursor-pointer"
              >
                {uploading ? (
                  <><LoaderCircle className="icone mr-1 animate-spin" aria-hidden="true" /> Enviando...</>
                ) : (
                  <><Check className="icone mr-1" aria-hidden="true" /> Usar esta foto</>
                )}
              </button>
              <button
                onClick={handleDescartarFoto}
                disabled={uploading}
                className="flex-1 bg-gray-800 border border-gray-700 text-white font-bold p-3 rounded-lg text-sm hover:bg-gray-700 transition-all disabled:opacity-50 cursor-pointer"
              >
                <SwitchCamera className="icone mr-1" aria-hidden="true" /> Tirar outra
              </button>
            </div>
          </div>
        )}

        {checkinFeitoHoje ? (
          <div className="space-y-2">
            <button
              disabled
              className="w-full bg-gray-800/50 border border-gray-700 text-gray-400 font-bold p-3 rounded-lg text-sm flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <Lock className="icone text-brand" aria-hidden="true" /> Check-in de Hoje Concluído! (Liberado Amanhã)
            </button>
            {fotoCheckinURL && (
              <button
                onClick={abrirModalCompartilhar}
                className="w-full text-brand text-xs font-bold py-2 rounded-lg hover:bg-brand/10 transition-all cursor-pointer"
              >
                <Share2 className="icone mr-1" aria-hidden="true" /> Compartilhar nos grupos
              </button>
            )}
          </div>
        ) : !fotoPreviaUrl ? (
          <div className="space-y-1.5">
            <button
              onClick={handleIniciarCheckin}
              disabled={uploading}
              className="w-full bg-brand/10 border border-brand text-brand font-bold p-3 rounded-lg text-sm flex items-center justify-center gap-2 hover:bg-brand hover:text-black transition-all disabled:opacity-50 cursor-pointer"
            >
              {uploading ? (
                <><LoaderCircle className="icone animate-spin" aria-hidden="true" /> Enviando...</>
              ) : obtendoLocalizacao ? (
                <><LocateFixed className="icone animate-spin" aria-hidden="true" /> Obtendo localização...</>
              ) : (
                <><Camera className="icone" aria-hidden="true" /> Foto na Academia • +{CHECKIN_XP} XP</>
              )}
            </button>
            <p className="text-[11px] text-gray-500 text-center">+10 Força • +5 Resistência • +3 Disciplina</p>
          </div>
        ) : null}

        {/* Selo de verificação do check-in de hoje */}
        {checkinHojeVerificado && (
          <p className="text-xs text-brand font-semibold flex items-center gap-1.5 bg-brand/10 border border-brand/40 rounded-lg px-3 py-2">
            <MapPin className="icone" aria-hidden="true" />
            Check-in verificado na academia{academia?.nome ? ` • ${academia.nome}` : ''}
          </p>
        )}
        {checkinFeitoHoje && !checkinHojeVerificado && (
          <p className="text-xs text-gray-400 font-semibold flex items-center gap-1.5 bg-gray-900/50 border border-gray-800 rounded-lg px-3 py-2">
            <MapPin className="icone" aria-hidden="true" />
            Check-in de hoje sem verificação de localização
          </p>
        )}

        {/* Minha Academia: cadastro da academia para verificar o check-in */}
        <button
          onClick={abrirModalAcademia}
          className="w-full bg-gray-900/50 border border-gray-800 text-gray-300 font-semibold p-3 rounded-lg text-xs flex items-center justify-center gap-2 hover:border-brand/50 transition-all cursor-pointer"
        >
          <MapPin className="icone text-brand" aria-hidden="true" />
          {academia?.nome ? `Minha Academia: ${academia.nome}` : 'Minha Academia — cadastrar para verificar o check-in'}
        </button>
      </div>

      {/* Resumo Treino + Metas */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-left">
          <p className="text-xs text-gray-400 font-bold mb-1">
            <Target className="icone text-brand" aria-hidden="true" /> Objetivo:
          </p>
          <p className="text-xs text-brand font-semibold mb-2">{usuarioDados?.objetivo || 'Saúde'}</p>
          <p className="text-xs text-gray-400 font-bold mb-1">
            <Dumbbell className="icone text-brand" aria-hidden="true" /> Treino Hoje:
          </p>
          <div className="text-xs text-gray-300 leading-relaxed">
            {exerciciosHoje.length === 0 ? (
              'Nenhum treino definido.'
            ) : (
              exerciciosHoje.map((ex, i) => <div key={i}>• {ex}</div>)
            )}
          </div>
        </div>
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
          <p className="text-xs text-gray-400 font-bold">
            <ListChecks className="icone text-brand" aria-hidden="true" /> Metas do Dia:
          </p>
          <p className="text-[9px] text-gray-500">Conclua na aba Metas para ganhar XP.</p>
          <div className="space-y-1 text-[11px] text-gray-300">
            {listaMetas.length === 0 ? (
              <span className="text-gray-500">Sem metas cadastradas.</span>
            ) : (
              listaMetas.map((m) => {
                const feito = isMetaConcluida(usuarioDados, m)
                return (
                  <div
                    key={m.id || m.nome}
                    className="w-full flex items-center gap-1.5 text-left rounded px-1 py-2.5"
                  >
                    {feito ? <Check className="icone text-brand" aria-hidden="true" /> : <X className="icone text-red-500" aria-hidden="true" />}
                    <span className={feito ? 'line-through text-gray-500' : ''}>{m.nome}</span>
                    <span className="ml-auto text-[10px] text-brand font-bold shrink-0">+{m.xp} XP</span>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* Ranking */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-brand text-sm flex items-center gap-2">
          <Trophy className="icone" aria-hidden="true" /> Ranking da Temporada
        </h3>
        <div className="space-y-1 text-xs">
          {carregandoRanking ? (
            <p className="text-gray-500">Carregando...</p>
          ) : (usuarioDados?.amigos || []).length === 0 ? (
            <div className="text-center py-2 space-y-2">
              <p className="text-sm text-gray-400 font-bold">Você ainda não tem amigos no ranking.</p>
              <p className="text-xs text-gray-500">Adicione amigos para disputar com eles!</p>
              <button
                onClick={() => onNavigate && onNavigate('amigos', { abaAmigos: 'amigos' })}
                className="mt-1 bg-brand text-black text-xs font-bold px-4 py-2 rounded-xl"
              >
                Adicionar amigos
              </button>
            </div>
          ) : (
            ranking.slice(0, 5).map((d, i) => {
              const isMe = d.id === user?.uid
              const abrirPerfil = () => {
                if (!onNavigate) return
                if (isMe) onNavigate('perfil')
                else onNavigate('perfil-publico', { id: d.id, origem: 'home' })
              }
              return (
                <div
                  key={d.id || i}
                  onClick={abrirPerfil}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') abrirPerfil() }}
                  className={`flex justify-between items-center p-2 rounded border cursor-pointer hover:border-brand/50 transition-colors ${
                    isMe ? 'bg-brand/10 border-brand/50' : 'bg-gray-900/40 border-gray-800'
                  }`}
                >
                  <span className="font-bold text-gray-300">
                    #{i + 1} <span style={corNickname(d) ? { color: corNickname(d) } : undefined}>@{nomeExibicao(d)}</span>
                    {isMe && <span className="text-brand ml-1">(Você)</span>}
                  </span>
                  <span className="text-brand font-bold">{d.xpTemporada || 0} XP</span>
                </div>
              )
            })
          )}
        </div>
        <button
          onClick={() => onNavigate && onNavigate('ranking')}
          className="w-full text-center text-xs text-brand font-bold hover:underline pt-1 py-2.5 cursor-pointer"
        >
          Ver ranking completo →
        </button>
      </div>
      {/* Modal: Minha Academia — cadastro para verificar o check-in */}
      <Modal open={academiaModalOpen} onClose={() => setAcademiaModalOpen(false)} title="Minha Academia">
        <div className="space-y-3">
          <p className="text-sm text-gray-300">
            Cadastre sua academia para verificar o check-in: quando você fizer o check-in
            estando nela, ele aparece como verificado.
          </p>

          <div>
            <label className="text-xs font-bold text-gray-400 block mb-1">Nome da academia</label>
            <input
              type="text"
              value={nomeAcademia}
              onChange={(e) => setNomeAcademia(e.target.value)}
              placeholder="Ex.: Smart Fit Taboão"
              maxLength={60}
              className="w-full bg-gray-900/50 border border-gray-800 rounded-lg px-3 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus:border-brand"
            />
          </div>

          <button
            onClick={handleCapturarLocalizacaoAcademia}
            disabled={capturandoLocalizacao}
            className="w-full bg-gray-900/50 border border-gray-800 text-gray-300 font-semibold p-3 rounded-lg text-sm flex items-center justify-center gap-2 hover:border-brand/50 transition-all disabled:opacity-50 cursor-pointer"
          >
            {capturandoLocalizacao ? (
              <><LocateFixed className="icone text-brand animate-spin" aria-hidden="true" /> Capturando localização...</>
            ) : (
              <><LocateFixed className="icone text-brand" aria-hidden="true" /> Usar minha localização atual</>
            )}
          </button>

          {posicaoAcademia && (
            <p className="text-xs text-brand bg-brand/10 border border-brand/40 rounded-lg px-3 py-2 flex items-center gap-1.5">
              <Check className="icone" aria-hidden="true" />
              Localização capturada: {posicaoAcademia.lat.toFixed(5)}, {posicaoAcademia.lng.toFixed(5)}
            </p>
          )}

          <p className="text-xs text-gray-400 bg-gray-900/50 border border-gray-800 rounded-lg px-3 py-2 flex items-center gap-2">
            <Info className="icone text-brand" aria-hidden="true" />
            Raio de verificação: {RAIO_VERIFICACAO_PADRAO_M} m ao redor da academia
          </p>

          <div className="flex gap-2">
            <button
              onClick={handleSalvarAcademia}
              disabled={salvandoAcademia}
              className="flex-1 bg-brand text-black font-bold p-3 rounded-lg text-sm hover:opacity-90 transition-all disabled:opacity-50"
            >
              {salvandoAcademia ? (
                <><LoaderCircle className="icone mr-1 animate-spin" aria-hidden="true" /> Salvando...</>
              ) : (
                'Salvar academia'
              )}
            </button>
            <button
              onClick={() => setAcademiaModalOpen(false)}
              disabled={salvandoAcademia}
              className="flex-1 bg-gray-800 border border-gray-700 text-white font-bold p-3 rounded-lg text-sm hover:bg-gray-700 transition-all disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>

          {academia && (
            <button
              onClick={handleRemoverAcademia}
              disabled={salvandoAcademia}
              className="w-full text-xs text-red-400 font-semibold py-1 hover:text-red-300 transition-all disabled:opacity-50"
            >
              <Trash2 className="icone mr-1" aria-hidden="true" /> Remover academia cadastrada
            </button>
          )}
        </div>
      </Modal>

      {/* Modal: compartilhar check-in nos grupos */}
      <Modal open={shareModalOpen} onClose={() => setShareModalOpen(false)} title="Compartilhar check-in">
        {carregandoGrupos ? (
          <p className="text-xs text-gray-500 text-center py-2">
            <LoaderCircle className="icone mr-1 animate-spin" aria-hidden="true" /> Carregando seus grupos...
          </p>
        ) : grupos.length === 0 ? (
          <div className="space-y-3">
            <EstadoVazio
              simples
              icone="shield"
              titulo="Você ainda não participa de nenhum clã."
              texto="Entre ou crie um clã para compartilhar seus check-ins com o grupo."
              acaoLabel="Ver clãs"
              onAcao={() => {
                setShareModalOpen(false)
                if (onNavigate) onNavigate('grupos')
              }}
            />
            <button
              onClick={() => setShareModalOpen(false)}
              className="w-full bg-gray-800 border border-gray-700 text-white font-bold p-3 rounded-lg text-sm hover:bg-gray-700 transition-all"
            >
              Fechar
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-gray-300">Compartilhe seu check-in de hoje com seus grupos:</p>
            <div className="space-y-2">
              {grupos.map((g) => (
                <label
                  key={g.id}
                  className="flex items-center gap-3 bg-gray-900/50 p-3 rounded-lg border border-gray-800 cursor-pointer hover:border-brand/50 transition-all"
                >
                  <input
                    type="checkbox"
                    checked={gruposSelecionados.includes(g.id)}
                    onChange={() => toggleGrupoSelecionado(g.id)}
                    className="accent-green-500 w-4 h-4"
                  />
                  <span className="text-sm text-white font-semibold">{g.nome || 'Grupo'}</span>
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleCompartilharCheckin}
                disabled={gruposSelecionados.length === 0 || compartilhando}
                className="flex-1 bg-brand text-black font-bold p-3 rounded-lg text-sm hover:opacity-90 transition-all disabled:opacity-50"
              >
                {compartilhando ? (
                  <><LoaderCircle className="icone mr-1 animate-spin" aria-hidden="true" /> Compartilhando...</>
                ) : (
                  'Compartilhar'
                )}
              </button>
              <button
                onClick={() => setShareModalOpen(false)}
                disabled={compartilhando}
                className="flex-1 bg-gray-800 border border-gray-700 text-white font-bold p-3 rounded-lg text-sm hover:bg-gray-700 transition-all disabled:opacity-50"
              >
                Agora não
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  )
}
