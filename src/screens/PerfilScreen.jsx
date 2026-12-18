import React, { useState, useRef, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { calcularProgressoRPG, NOMES_MESES, isAdminUid, currentMonthKey } from '../lib/constants'
import Avatar from '../components/Avatar'
import LigaBadge from '../components/LigaBadge'
import Tutorial from '../components/Tutorial'
import { useTravarRolagemFundo } from '../hooks/useTravarRolagemFundo'
import { uploadFotoUsuario } from '../utils/photoStorage'
import { updateProfile } from 'firebase/auth'
import { auth } from '../firebase'
import { Pencil, Swords, Ban, Bell, Bot, Brain, Calendar, CalendarCheck, CalendarDays, Camera, ChartColumn, Check, CircleHelp, Coins, Download, Dumbbell, Ellipsis, FileText, Flame, HeartPulse, ListChecks, LoaderCircle, LogOut, Medal, Menu, Share2, ShieldCheck, ShieldHalf, Store, Target, Trophy, UserPlus, Users, WandSparkles, X } from 'lucide-react'
import { normalizarNickname, validarNickname, verificarNicknameDisponivel } from '../utils/nickname'
import { buscarItemPorId, equiparItem, desequiparItem, itemEquipadoPorTipo, corNickname, bannerEquipado, estiloFundoBanner, ITENS_LOJA, TIPOS_EQUIPAVEIS, TIPOS_ITEM, ROTULO_ORIGINAL } from '../utils/loja'
import { nomeExibicao } from '../utils/firestoreHelpers'
import { atualizarDadosPrivados } from '../utils/perfilPrivado'
import { compartilharPerfil } from '../utils/perfilPublico'
import { podeInstalar, aoMudarInstalacao, instalarApp, ehIOS, jaInstalado } from '../utils/instalarApp'
import {
  pushConfigurado,
  estadoPermissaoPush,
  solicitarPermissaoPush,
  removerTokenPush,
} from '../utils/pushNotificacoes'
import Icone from '../components/Icone'
import { excluirMinhaConta, metodoLoginAtual } from '../utils/excluirConta'

// Opções de objetivo — AS MESMAS do cadastro (AuthScreen.jsx): os valores
// curtos são os gravados no documento privado; os rótulos são os exibidos
// na tela. Manter sincronizado com o select de cadastro.
const OPCOES_OBJETIVO = [
  { valor: 'Emagrecer', rotulo: 'Emagrecer & Queimar Gordura' },
  { valor: 'Ganhar massa', rotulo: 'Ganhar Massa Muscular' },
  { valor: 'Definição', rotulo: 'Definição Muscular' },
  { valor: 'Força', rotulo: 'Aumento de Força' },
  { valor: 'Saúde', rotulo: 'Saúde e Qualidade de Vida' },
]

// Tela de perfil do usuário logado. O fragmento anterior deste arquivo
// era apenas o JSX de um modal de recorte de foto, sem imports,
// componente ou exports — irrecuperável — e foi substituído por uma
// tela completa. O modal de foto não foi recriado (lógica perdida).
export default function PerfilScreen({ onNavigate }) {
  const { user, usuarioDados, atualizarUsuario, logout } = useAuth()
  const toast = useToast()
  const [saindo, setSaindo] = useState(false)
  const [erroLogout, setErroLogout] = useState(null)

  // Excluir conta: confirmação forte em duas etapas (aviso do que
  // será apagado → digitar EXCLUIR + reautenticação). Etapa 0 =
  // fechado, 1 = aviso, 2 = confirmação final.
  const [etapaExclusao, setEtapaExclusao] = useState(0)
  const [textoExclusao, setTextoExclusao] = useState('')
  const [senhaExclusao, setSenhaExclusao] = useState('')
  const [excluindoConta, setExcluindoConta] = useState(false)
  const [erroExclusao, setErroExclusao] = useState(null)
  const [trocandoFoto, setTrocandoFoto] = useState(false)
  const fotoInputRef = useRef(null)

  // Troca de nickname: campo editável com checagem de unicidade
  const [editandoNick, setEditandoNick] = useState(false)
  const [novoNick, setNovoNick] = useState('')
  const [erroNick, setErroNick] = useState('')
  const [salvandoNick, setSalvandoNick] = useState(false)

  // Troca de objetivo: select com as mesmas 5 opções do cadastro. Grava
  // no documento privado (atualizarDadosPrivados) — o objetivo nunca vai
  // para o documento público. O onSnapshot do AuthContext propaga o novo
  // objetivo para o Perfil e a Home sem recarregar a página.
  const [editandoObjetivo, setEditandoObjetivo] = useState(false)
  const [novoObjetivo, setNovoObjetivo] = useState('')
  const [salvandoObjetivo, setSalvandoObjetivo] = useState(false)
  // Valor otimista: a tela mostra o objetivo novo na hora do toque e
  // reverte se a gravação falhar (nunca "salvo" falso). Quando o
  // onSnapshot confirma o mesmo valor, o otimista é dispensado.
  const [objetivoOtimista, setObjetivoOtimista] = useState(null)

  // Tutorial "Como funciona": reabre o onboarding mesmo para quem já viu
  const [mostrarTutorial, setMostrarTutorial] = useState(false)

  // Instalar o app na tela inicial (PWA): o item do menu só aparece
  // quando dá para instalar (Android com prompt pronto ou iPhone) e
  // some depois de instalado.
  const [mostrarInstalar, setMostrarInstalar] = useState(() => podeInstalar())
  useEffect(() => aoMudarInstalacao(() => setMostrarInstalar(podeInstalar())), [])

  const handleInstalarApp = async () => {
    if (ehIOS()) {
      toast.showToast('No iPhone: toque em Compartilhar e depois em "Adicionar à Tela de Início".', 'success')
      return
    }
    const { resultado } = await instalarApp()
    if (resultado === 'aceito') {
      toast.showToast('Gym Wars instalado! Procure o ícone na tela inicial.', 'success')
    } else if (resultado === 'indisponivel') {
      toast.showToast('Abra o menu do navegador e toque em "Instalar aplicativo".', 'success')
    }
  }

  // Lembrete inteligente de check-in: botão discreto no menu para
  // ativar/desativar quando quiser (a oferta automática aparece uma
  // vez após o login — ModalLembreteCheckin). Some enquanto a chave
  // VAPID não estiver configurada, para não oferecer o que não funciona.
  const [lembreteAtivo, setLembreteAtivo] = useState(
    () => estadoPermissaoPush() === 'granted'
  )
  const [alternandoLembrete, setAlternandoLembrete] = useState(false)
  useEffect(() => {
    setLembreteAtivo(
      estadoPermissaoPush() === 'granted' && usuarioDados?.lembreteCheckinAtivo !== false
    )
  }, [usuarioDados?.lembreteCheckinAtivo])

  const handleAlternarLembrete = async () => {
    if (!user?.uid || alternandoLembrete) return
    if (ehIOS() && !jaInstalado()) {
      toast.showToast(
        'No iPhone o lembrete só funciona com o app na tela inicial: Compartilhar → "Adicionar à Tela de Início".',
        'success'
      )
      return
    }
    setAlternandoLembrete(true)
    try {
      if (lembreteAtivo) {
        await removerTokenPush(user.uid)
        await atualizarDadosPrivados(user.uid, { lembreteCheckinAtivo: false }).catch(() => {})
        setLembreteAtivo(false)
        toast.showToast('Lembrete de treino desativado.', 'success')
      } else if (estadoPermissaoPush() === 'denied') {
        toast.showToast(
          'As notificações estão bloqueadas para o Gym Wars. Libere nos ajustes do aparelho e tente de novo.',
          'error'
        )
      } else {
        const resultado = await solicitarPermissaoPush(user.uid)
        if (resultado.sucesso) {
          await atualizarDadosPrivados(user.uid, { lembreteCheckinAtivo: true }).catch(() => {})
          setLembreteAtivo(true)
          toast.showToast('Lembrete de treino ativado! 💪', 'success')
        } else {
          toast.showToast(resultado.motivo || 'Não foi possível ativar o lembrete.', 'error')
        }
      }
    } finally {
      setAlternandoLembrete(false)
    }
  }

  // Menu "Personalizar perfil" (botão ⋯ no cartão do usuário): edita os
  // itens comprados na Loja sem precisar ir até lá — banner, título,
  // moldura, tema, cor de nick — e o nickname. Só lista o que já foi
  // comprado; equipar reutiliza equiparItem (utils/loja.js).
  const [menuPersonalizar, setMenuPersonalizar] = useState(false)
  const [equipandoId, setEquipandoId] = useState(null)
  const [emailCopiado, setEmailCopiado] = useState(false)

  // Trava a rolagem da página de fundo enquanto o menu está aberto:
  // sem isso, no iOS o gesto de rolar dentro do menu rola o Perfil
  // de trás e o menu fica parado.
  useTravarRolagemFundo(menuPersonalizar)

  // Copiar o e-mail (o texto truncado não mostra o endereço completo).
  const handleCopiarEmail = async () => {
    const email = usuarioDados?.email || user?.email
    if (!email) return
    try {
      await navigator.clipboard.writeText(email)
      setEmailCopiado(true)
      setTimeout(() => setEmailCopiado(false), 2000)
      toast.showToast('E-mail copiado!', 'success')
    } catch (err) {
      toast.showToast('Não foi possível copiar o e-mail.', 'error')
    }
  }

  const rpg = calcularProgressoRPG(usuarioDados?.xp || 0)
  const xp = usuarioDados?.xp || 0

  // Itens equipados da Loja (por tipo): título, moldura, tema, banner e
  // cor de nick ficam equipados ao mesmo tempo, cada um no seu tipo.
  // Título substitui o título do nível; moldura envolve o avatar; banner
  // muda o fundo do cartão; cor de nick colore o @nickname. Comprados com
  // moedas, nunca com XP do ranking.
  const tituloEquipado = itemEquipadoPorTipo(usuarioDados, 'titulo')
  const tituloExibido = tituloEquipado ? tituloEquipado.nome : rpg.titulo
  // Cor do título: a do título equipado; sem título, a do tema equipado
  // (Tema Fogo deixa o título vermelho); sem nenhum, a cor do nível.
  const temaEquipado = itemEquipadoPorTipo(usuarioDados, 'tema')
  const corTitulo = tituloEquipado ? tituloEquipado.cor : (temaEquipado ? temaEquipado.cor : null)
  const molduraEquipada = itemEquipadoPorTipo(usuarioDados, 'moldura')
  const banner = bannerEquipado(usuarioDados)
  const corNick = corNickname(usuarioDados)

  // Itens comprados por tipo (só o que o usuário já tem aparece no menu
  // "Personalizar perfil"). A lista vem do catálogo fixo + os exclusivos
  // de sábado já comprados (reconstruídos pelo ID — sem isso, quem
  // desequipar um exclusivo não conseguiria equipar de novo por aqui).
  const idsComprados = new Set(Array.isArray(usuarioDados?.itensComprados) ? usuarioDados.itensComprados : [])
  const compradosPorTipo = (tipo) => [
    ...ITENS_LOJA.filter((item) => item.tipo === tipo && idsComprados.has(item.id)),
    ...[...idsComprados]
      .map((id) => buscarItemPorId(id))
      .filter((item) => item && item.exclusivoSabado && item.tipo === tipo),
  ]

  // Equipar pelo menu: mesmo caminho da Loja (equiparItem valida no
  // catálogo e exige que o item já tenha sido comprado). O onSnapshot do
  // AuthContext propaga o novo equipado para Perfil e Home na hora.
  const handleEquiparNoMenu = async (item) => {
    if (!user?.uid || equipandoId) return
    setEquipandoId(item.id)
    try {
      const resultado = await equiparItem(user.uid, item)
      if (resultado.sucesso) {
        toast.showToast(`${item.nome} equipado!`, 'success')
      } else {
        toast.showToast(resultado.erro || 'Não foi possível equipar.', 'error')
      }
    } finally {
      setEquipandoId(null)
    }
  }

  // "Deixar sem nada" de um tipo: remove o equipado e volta ao original
  // (título do nível, avatar sem moldura, tema verde, banner sólido,
  // nick branco). O item continua comprado — só sai do uso.
  const handleDesequiparNoMenu = async (tipo) => {
    if (!user?.uid || equipandoId) return
    const chave = `sem-nada-${tipo}`
    setEquipandoId(chave)
    try {
      const resultado = await desequiparItem(user.uid, tipo)
      if (resultado.sucesso) {
        toast.showToast('Voltou ao original!', 'success')
      } else {
        toast.showToast(resultado.erro || 'Não foi possível remover.', 'error')
      }
    } finally {
      setEquipandoId(null)
    }
  }

  // Prévia pequena de um item no menu: banner mostra a imagem/gradiente,
  // cor de nick mostra o círculo da cor, os demais mostram o ícone.
  const previaItem = (item) => {
    if (item.tipo === 'banner') {
      const estilo = item.imagem
        ? { backgroundImage: `url(${item.imagem})`, backgroundSize: 'cover', backgroundPosition: 'center' }
        : { backgroundImage: item.gradiente }
      return <span className="w-16 h-6 rounded overflow-hidden shrink-0 border border-gray-700" style={estilo} />
    }
    if (item.tipo === 'cor-nick') {
      return <span className="w-6 h-6 rounded-full shrink-0 border border-gray-700" style={{ backgroundColor: item.cor }} />
    }
    return (
      <span className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center" style={{ backgroundColor: `${item.cor}26`, color: item.cor }}>
        <Icone nome={item.icone} className="text-[11px]" />
      </span>
    )
  }

  // Liga mensal: XP do mês corrente. Na virada do mês, xpMensal só é
  // zerado no próximo ganho de XP (utils/xp.js) — até lá, mesXp ainda é
  // o mês passado e o valor guardado NÃO é deste mês: exibir 0.
  const xpMensal = usuarioDados?.mesXp === currentMonthKey() ? usuarioDados?.xpMensal || 0 : 0
  const nomeMesAtual = NOMES_MESES[new Date().getMonth()].toLowerCase()

  // Liga do mês anterior: esta tela não a exibe; a derivação a partir
  // do ranking arquivado (M-14, só leitura) vive em RankingScreen.jsx.
  // (Antes, este efeito chamava registrarLigaMesAnterior, que gravava
  // ligaMesAnterior no perfil — escrita removida em M-14.)

  // Troca da foto de perfil: upload via photoStorage, salva a URL no
  // Firestore (users/{uid}.photoURL) e no perfil do Firebase Auth.
  // O onSnapshot do AuthContext propaga a nova foto para o Perfil, a Home
  // e o Ranking sem precisar recarregar a página.
  const handleTrocarFoto = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !user?.uid) return

    setTrocandoFoto(true)
    try {
      const url = await uploadFotoUsuario(user.uid, file, 'avatar')
      const resultado = await atualizarUsuario({ photoURL: url })
      if (!resultado?.sucesso) {
        throw new Error(resultado?.erro || 'Não foi possível salvar a foto.')
      }
      // Mantém o perfil do Firebase Auth sincronizado com o Firestore
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { photoURL: url })
      }
      toast.showToast('Foto de perfil atualizada!', 'success')
    } catch (err) {
      console.error('Erro ao trocar foto de perfil:', err)
      toast.showToast('Não foi possível trocar a foto. Tente novamente.', 'error')
    } finally {
      setTrocandoFoto(false)
      // Limpa o input para permitir trocar novamente pelo mesmo arquivo
      if (fotoInputRef.current) fotoInputRef.current.value = ''
    }
  }

  // Compartilhar perfil: navigator.share com fallback de copiar o link
  // (https://gym-wars-np98.vercel.app/perfil/<nickname>).
  const handleCompartilharPerfil = async () => {
    const res = await compartilharPerfil(usuarioDados?.nickname || '')
    if (res.sucesso) {
      toast.showToast(res.modo === 'copiado' ? 'Link do perfil copiado!' : 'Perfil compartilhado!', 'success')
    } else if (!res.cancelado) {
      toast.showToast(res.erro || 'Não foi possível compartilhar o perfil.', 'error')
    }
  }

  const handleLogout = async () => {
    setErroLogout(null)
    setSaindo(true)
    try {
      await logout()
      // O onAuthStateChanged do App.jsx detecta a saída e volta ao AuthScreen
    } catch (err) {
      console.error('Erro ao sair:', err)
      setErroLogout('Não foi possível sair. Tente novamente.')
      setSaindo(false)
    }
  }

  // Troca de nickname: normaliza (minúsculas, sem '@'), valida o formato
  // e só salva se nenhum outro usuário já usa esse nickname. O nickname é
  // salvo sempre normalizado, então a comparação ignora maiúsculas/
  // minúsculas. Como amigos, convites, clãs e chats usam o uid como chave
  // e o nickname só como exibição (lida do doc users/{uid}), a troca não
  // quebra nenhum vínculo — e o onSnapshot do AuthContext propaga o novo
  // nickname para o Perfil, a Home e o Ranking sem recarregar a página.
  const fecharExclusao = () => {
    if (excluindoConta) return
    setEtapaExclusao(0)
    setTextoExclusao('')
    setSenhaExclusao('')
    setErroExclusao(null)
  }

  const handleExcluirConta = async () => {
    if (excluindoConta) return
    setErroExclusao(null)
    setExcluindoConta(true)
    const res = await excluirMinhaConta({ senha: senhaExclusao })
    if (res.sucesso) {
      // A conta de login já foi apagada: o onAuthStateChanged do
      // App.jsx volta para a tela de entrada sozinho.
      toast.showToast('Sua conta foi excluída. Sentiremos sua falta! 💪', 'success')
      setEtapaExclusao(0)
    } else {
      setErroExclusao(res.erro || 'Não foi possível excluir a conta agora.')
      setExcluindoConta(false)
    }
  }

  const handleSalvarNickname = async () => {
    const normalizado = normalizarNickname(novoNick)
    const validacao = validarNickname(normalizado)
    if (!validacao.valido) {
      setErroNick(validacao.erro)
      return
    }
    const atual = (usuarioDados?.nickname || '').toLowerCase()
    if (normalizado === atual) {
      setErroNick('Esse já é o seu nickname atual.')
      return
    }

    setErroNick('')
    setSalvandoNick(true)
    try {
      const livre = await verificarNicknameDisponivel(normalizado, user.uid)
      if (!livre) {
        setErroNick('Esse nickname já está em uso. Tente outro.')
        return
      }
      const resultado = await atualizarUsuario({ nickname: normalizado })
      if (!resultado?.sucesso) {
        throw new Error(resultado?.erro || 'Não foi possível salvar o nickname.')
      }
      toast.showToast('Nickname atualizado!', 'success')
      setEditandoNick(false)
    } catch (err) {
      console.error('Erro ao trocar nickname:', err)
      setErroNick('Não foi possível salvar. Tente novamente.')
    } finally {
      setSalvandoNick(false)
    }
  }

  // Objetivo atual (documento privado, via usuarioDados mesclado) e o
  // rótulo exibido. Se o valor guardado não for uma das 5 opções (dado
  // antigo), o select abre no padrão 'Emagrecer' e o texto mostra o valor
  // guardado (ou 'Não definido' se não houver nenhum).
  const objetivoGravado = usuarioDados?.objetivo || ''
  const objetivoAtual = objetivoOtimista ?? objetivoGravado
  const objetivoValido = OPCOES_OBJETIVO.some((op) => op.valor === objetivoAtual) ? objetivoAtual : 'Emagrecer'
  const rotuloObjetivoAtual = OPCOES_OBJETIVO.find((op) => op.valor === objetivoAtual)?.rotulo || objetivoAtual || 'Não definido'

  // Troca de objetivo: grava o valor curto no documento privado. Se for o
  // mesmo de antes, só fecha a edição.
  const handleSalvarObjetivo = async () => {
    if (!user?.uid) return
    if (novoObjetivo === objetivoAtual) {
      setEditandoObjetivo(false)
      return
    }
    setSalvandoObjetivo(true)
    setObjetivoOtimista(novoObjetivo)
    setEditandoObjetivo(false)
    try {
      const resultado = await atualizarDadosPrivados(user.uid, { objetivo: novoObjetivo })
      if (!resultado?.sucesso) {
        throw new Error(resultado?.erro || 'Não foi possível salvar o objetivo.')
      }
      toast.showToast('Objetivo atualizado!', 'success')
    } catch (err) {
      console.error('Erro ao trocar objetivo:', err)
      setObjetivoOtimista(null)
      toast.showToast('Não foi possível salvar o objetivo. Tente novamente.', 'error')
    } finally {
      setSalvandoObjetivo(false)
    }
  }

  const atributos = [
    { nome: 'Força', valor: usuarioDados?.forca || 0, icone: Dumbbell, cor: 'text-red-400' },
    { nome: 'Resistência', valor: usuarioDados?.resistencia || 0, icone: HeartPulse, cor: 'text-blue-400' },
    { nome: 'Disciplina', valor: usuarioDados?.disciplina || 0, icone: Brain, cor: 'text-purple-400' },
  ]

  return (
    <section className="space-y-5 fade-in">
      <h2 className="text-2xl font-bold text-brand">Perfil do Personagem</h2>
      {/* Cartão do usuário — banner equipado como fundo, por baixo do
          conteúdo (nome, XP, atributos). Um véu escuro sobre a imagem
          mantém o texto legível. Sem banner, o cartão fica com a cor sólida. */}
      <div className="relative rounded-xl border border-gray-800 overflow-hidden" style={estiloFundoBanner(banner)}>
        {/* Botão ⋯ — abre "Personalizar perfil": edita banner, título,
            moldura, tema, cor de nick e nickname sem ir até a Loja.
            Só o ícone, sem rótulo, 44px (o rótulo "Personalizar"
            cobria o nickname). */}
        <button
          type="button"
          onClick={() => setMenuPersonalizar(true)}
          aria-label="Personalizar perfil"
          title="Personalizar perfil"
          className="absolute top-2 right-2 z-10 w-11 h-11 rounded-full bg-black/50 backdrop-blur border border-white/20 text-white flex items-center justify-center hover:bg-black/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Ellipsis className="icone text-base" aria-hidden="true" />
        </button>
        {/* Véu escuro sobre o banner de fundo: a imagem fica visível por
            baixo do conteúdo, mas o texto continua legível. */}
        <div aria-hidden="true" className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(13,14,21,0.45) 0%, rgba(13,14,21,0.72) 100%)' }} />
        <div className="relative p-4 space-y-4">
        <div className="flex items-center gap-5">
          <div className="flex flex-col items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => !trocandoFoto && fotoInputRef.current?.click()}
              disabled={trocandoFoto}
              aria-label="Trocar foto de perfil"
              title="Trocar foto de perfil"
              className="relative rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-70"
            >
              <Avatar photoURL={usuarioDados?.photoURL} nome={nomeExibicao(usuarioDados)} size="lg" frame={molduraEquipada} />
              {/* Ícone de câmera: indica que o avatar é tocável */}
              <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-brand text-black flex items-center justify-center border-2 border-cardBg shadow">
                {trocandoFoto ? (
                  <LoaderCircle className="icone text-xs animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="icone text-xs" aria-hidden="true" />
                )}
              </span>
              {trocandoFoto && (
                <span className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center">
                  <LoaderCircle className="icone text-white text-xl animate-spin" aria-hidden="true" />
                </span>
              )}
            </button>
            <input
              type="file"
              ref={fotoInputRef}
              accept="image/*"
              className="hidden"
              onChange={handleTrocarFoto}
            />
            <span className="text-[10px] text-gray-300 text-center leading-tight max-w-[96px]">
              {trocandoFoto ? 'Enviando foto...' : 'Trocar foto'}
            </span>
          </div>
          <div className="flex-1 min-w-0 relative z-10">
            <h2
              className="font-bold text-lg truncate"
              style={corNick ? { color: corNick } : { color: '#fff' }}
            >@{nomeExibicao(usuarioDados)}</h2>
            <p
              className="text-xs text-gray-400 break-all cursor-pointer hover:text-gray-200"
              title={usuarioDados?.email || user?.email || ''}
              onClick={handleCopiarEmail}
            >
              {usuarioDados?.email || user?.email || ''}
              {emailCopiado && <span className="text-brand ml-1">• copiado!</span>}
            </p>
            <span className={`text-xs font-semibold ${corTitulo ? '' : rpg.titleColor}`} style={corTitulo ? { color: corTitulo } : undefined}>{tituloExibido}</span>
            {/* Liga mensal — XP do mês corrente */}
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <LigaBadge xpMensal={xpMensal} />
              <span className="text-[11px] text-gray-400">
                — {xpMensal.toLocaleString('pt-BR')} XP em {nomeMesAtual}
              </span>
            </div>
          </div>
        </div>

        {/* Nível / XP */}
        <div>
          <div className="flex justify-between text-xs text-gray-400 mb-1">
            <span className="font-bold text-white">Nível {rpg.nivel}</span>
            <span>{rpg.xpAtualNivel || 0}/{rpg.xpNecessarioNivel || 100} XP</span>
          </div>
          <div className="w-full bg-gray-800 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-brand h-full transition-all duration-500"
              style={{ width: `${Math.min(100, rpg.pctNivel || 0)}%` }}
            ></div>
          </div>
          <p className="text-[11px] text-gray-500 mt-1">{xp} XP no total</p>
        </div>

        {/* Atributos */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-800/80 text-center text-xs">
          {atributos.map((a) => (
            <div key={a.nome} className="bg-gray-900/50 p-2 rounded-lg border border-gray-800">
              <span className={`${a.cor} font-bold block`}>
                <a.icone className="icone" aria-hidden="true" /> {a.valor}
              </span>
              <span className="text-[9px] text-gray-500 uppercase">{a.nome}</span>
            </div>
          ))}
        </div>
        </div>
      </div>

      {/* Troca de nickname */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3 text-sm">
        <h3 className="font-bold text-brand text-sm flex items-center gap-2">
          <Pencil className="w-4 h-4" /> Nickname
        </h3>
        {!editandoNick ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-white font-bold truncate">@{usuarioDados?.nickname || 'atleta'}</p>
              <p className="text-[11px] text-gray-500">É assim que outros atletas te encontram no app.</p>
            </div>
            <button
              onClick={() => { setNovoNick(usuarioDados?.nickname || ''); setErroNick(''); setEditandoNick(true) }}
              className="shrink-0 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-xs font-bold text-gray-200 hover:border-brand transition-colors"
            >
              Trocar
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={novoNick}
                onChange={(e) => setNovoNick(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleSalvarNickname() }}
                placeholder="novo_nickname"
                maxLength={20}
                autoCapitalize="off"
                autoCorrect="off"
                className="flex-1 min-w-0 bg-gray-900 border border-gray-700 px-3 py-2 rounded-lg text-xs text-white focus:outline-none focus:border-brand"
              />
              <button
                onClick={handleSalvarNickname}
                disabled={salvandoNick}
                className="bg-brand text-black font-bold px-4 py-2 rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
              >
                {salvandoNick ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
            <p className="text-[11px] text-gray-500">3 a 20 caracteres, só letras, números e underscore (_).</p>
            {erroNick && <p className="text-[11px] text-red-400">{erroNick}</p>}
            <button
              onClick={() => setEditandoNick(false)}
              className="text-[11px] text-gray-400 underline hover:text-white"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>

      {/* Troca de objetivo */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3 text-sm">
        <h3 className="font-bold text-brand text-sm flex items-center gap-2">
          <Target className="icone" aria-hidden="true" /> Objetivo principal
        </h3>
        {!editandoObjetivo ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-white font-bold truncate">{rotuloObjetivoAtual}</p>
              <p className="text-[11px] text-gray-500">Seu objetivo principal no app.</p>
            </div>
            <button
              onClick={() => { setNovoObjetivo(objetivoValido); setEditandoObjetivo(true) }}
              className="shrink-0 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-xs font-bold text-gray-200 hover:border-brand transition-colors"
            >
              Trocar
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex gap-2">
              <select
                value={novoObjetivo}
                onChange={(e) => setNovoObjetivo(e.target.value)}
                className="flex-1 min-w-0 bg-gray-900 border border-gray-700 px-3 py-2 rounded-lg text-xs text-white focus:outline-none focus:border-brand"
              >
                {OPCOES_OBJETIVO.map((op) => (
                  <option key={op.valor} value={op.valor}>{op.rotulo}</option>
                ))}
              </select>
              <button
                onClick={handleSalvarObjetivo}
                disabled={salvandoObjetivo}
                className="bg-brand text-black font-bold px-4 py-2 rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
              >
                {salvandoObjetivo ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
            <button
              onClick={() => setEditandoObjetivo(false)}
              className="text-[11px] text-gray-400 underline hover:text-white"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>

      {/* Estatísticas — grade 2x2 como no app antigo */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2 text-sm">
        <h3 className="font-bold text-brand text-sm flex items-center gap-2">
          <ChartColumn className="icone" aria-hidden="true" /> Estatísticas
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-800 text-center">
            <p className="text-xs text-gray-400 flex items-center justify-center gap-1">
              <Flame className="icone text-orange-400" aria-hidden="true" /> Sequência
            </p>
            <p className="text-base font-bold text-white">{usuarioDados?.streak || 0} {(usuarioDados?.streak || 0) === 1 ? 'dia' : 'dias'}</p>
            {(usuarioDados?.escudos || 0) > 0 && (
              <p className="text-[11px] font-bold text-sky-400">
                <ShieldHalf className="icone" aria-hidden="true" /> {usuarioDados.escudos} {usuarioDados.escudos === 1 ? 'escudo' : 'escudos'}
              </p>
            )}
          </div>
          <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-800 text-center">
            <p className="text-xs text-gray-400 flex items-center justify-center gap-1">
              <CalendarCheck className="icone text-brand" aria-hidden="true" /> Check-ins
            </p>
            <p className="text-base font-bold text-white">{usuarioDados?.checkinsTotal || 0}</p>
          </div>
          <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-800 text-center">
            <p className="text-xs text-gray-400 flex items-center justify-center gap-1">
              <Coins className="icone text-yellow-400" aria-hidden="true" /> Moedas
            </p>
            <p className="text-base font-bold text-white">{usuarioDados?.moedas || 0}</p>
          </div>
          <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-800 text-center">
            <p className="text-xs text-gray-400 flex items-center justify-center gap-1">
              <Target className="icone text-brand" aria-hidden="true" /> Objetivo
            </p>
            <p className="text-base font-bold text-white truncate">{objetivoAtual || 'Não definido'}</p>
          </div>
        </div>
        {usuarioDados?.criadoEm && (
          <p className="text-[11px] text-gray-500 text-center">
            Membro desde {new Date(usuarioDados.criadoEm).toLocaleDateString('pt-BR')}
          </p>
        )}
      </div>

      {/* Menu — acesso às demais telas do app */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2 text-sm">
        <h3 className="font-bold text-brand text-sm flex items-center gap-2">
          <Menu className="icone" aria-hidden="true" /> Menu
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'amigos', label: 'Amigos', Icone: Users },
            { id: 'convite', label: 'Convidar amigos', Icone: UserPlus },
            { id: 'compartilhar-perfil', label: 'Compartilhar perfil', Icone: Share2 },
            { id: 'grupos', label: 'Clãs', Icone: ShieldHalf },
            { id: 'assistente', label: 'Assistente IA', Icone: Bot },
            { id: 'metas', label: 'Metas', Icone: ListChecks },
            { id: 'evolucao', label: 'Minha Evolução', Icone: Camera },
            { id: 'conquistas', label: 'Conquistas', Icone: Medal },
            { id: 'desafios', label: 'Desafios', Icone: CalendarDays },
            { id: 'duelos', label: 'Duelos 1x1', Icone: Swords },
            { id: 'recordes', label: 'Meus Recordes', Icone: Trophy },
            { id: 'loja', label: 'Loja', Icone: Store },
            { id: 'fotos', label: 'Fotos de Evolução', Icone: Camera },
            { id: 'calendario', label: 'Calendário', Icone: Calendar },
            { id: 'como-funciona', label: 'Como funciona', Icone: CircleHelp },
            { id: 'privacidade', label: 'Privacidade', Icone: ShieldCheck },
            { id: 'termos', label: 'Termos de Uso', Icone: FileText },
            // Instalar na tela inicial (PWA): só aparece quando dá para
            // instalar e some depois de instalado.
            ...(mostrarInstalar
              ? [{ id: 'instalar-app', label: 'Instalar aplicativo', Icone: Download }]
              : []),
            // Lembrete inteligente de check-in (aviso no celular antes
            // do horário típico de treino): alterna ativar/desativar.
            ...(pushConfigurado()
              ? [{
                  id: 'lembrete-treino',
                  label: lembreteAtivo ? 'Desativar lembrete de treino' : 'Ativar lembrete de treino',
                  Icone: Bell,
                }]
              : []),
            // Painel do admin: entrada discreta, SÓ para o dono do app.
            // Para qualquer outro usuário este item nem existe no menu.
            ...(isAdminUid(user?.uid)
              ? [{ id: 'admin', label: 'Painel do Admin', Icone: ShieldCheck }]
              : []),
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => item.id === 'como-funciona' ? setMostrarTutorial(true) : item.id === 'compartilhar-perfil' ? handleCompartilharPerfil() : item.id === 'instalar-app' ? handleInstalarApp() : item.id === 'lembrete-treino' ? handleAlternarLembrete() : onNavigate && onNavigate(item.id)}
              className="flex items-center gap-2 bg-gray-900/50 border border-gray-800 rounded-lg p-3 text-left text-gray-200 font-bold text-xs hover:border-brand transition-colors"
            >
              <item.Icone className="icone text-brand shrink-0" aria-hidden="true" /> {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sair */}
      <div className="space-y-2">
        {erroLogout && <p className="text-red-400 text-xs text-center">{erroLogout}</p>}
        <button
          onClick={handleLogout}
          disabled={saindo}
          className="w-full bg-red-500/10 border border-red-500 text-red-400 font-bold p-3 rounded-xl text-sm flex items-center justify-center gap-2 hover:bg-red-500 hover:text-white transition-all disabled:opacity-50"
        >
          {saindo ? (
            <><LoaderCircle className="icone animate-spin" aria-hidden="true" /> A sair...</>
          ) : (
            <><LogOut className="icone" aria-hidden="true" /> Sair da conta</>
          )}
        </button>
        <button
          onClick={() => { setErroExclusao(null); setEtapaExclusao(1) }}
          className="w-full text-red-400/80 font-bold p-2 rounded-xl text-xs flex items-center justify-center gap-2 hover:text-red-400 transition-colors"
        >
          Excluir minha conta
        </button>
      </div>

      {/* Excluir conta — confirmação forte em duas etapas */}
      {etapaExclusao > 0 && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] overflow-y-auto overscroll-contain rolagem-toque bg-black/70"
          onClick={fecharExclusao}
        >
          <div className="min-h-full flex items-center justify-center p-4">
            <div
              className="w-full max-w-sm bg-cardBg border border-red-500/40 rounded-2xl p-5 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              {etapaExclusao === 1 ? (
                <>
                  <h3 className="font-bold text-red-400 text-base">Excluir sua conta?</h3>
                  <div className="text-sm text-gray-300 space-y-2">
                    <p>Isso apaga <strong className="text-white">para sempre</strong>:</p>
                    <ul className="list-disc pl-5 space-y-1 text-gray-400">
                      <li>Seu perfil, XP, nível, moedas e itens da loja</li>
                      <li>Check-ins, fotos, metas, peso e fotos de evolução</li>
                      <li>Amizades, duelos e suas postagens no feed</li>
                      <li>Conversas privadas e suas mensagens nos clãs</li>
                      <li>Sua participação nos clãs (a liderança passa para outro membro)</li>
                    </ul>
                    <p>Não tem como desfazer nem recuperar depois. Registros de compras são mantidos de forma anonimizada, por obrigação legal.</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={fecharExclusao}
                      className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 font-bold p-3 rounded-xl text-sm"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={() => setEtapaExclusao(2)}
                      className="flex-1 bg-red-500/10 border border-red-500 text-red-400 font-bold p-3 rounded-xl text-sm"
                    >
                      Continuar
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h3 className="font-bold text-red-400 text-base">Confirmação final</h3>
                  <div className="space-y-3">
                    <label className="block text-xs text-gray-400">
                      Digite <strong className="text-white">EXCLUIR</strong> para confirmar
                      <input
                        value={textoExclusao}
                        onChange={(e) => setTextoExclusao(e.target.value)}
                        placeholder="EXCLUIR"
                        autoCapitalize="characters"
                        className="mt-1 w-full bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-red-500"
                      />
                    </label>
                    {metodoLoginAtual() === 'password' && (
                      <label className="block text-xs text-gray-400">
                        Sua senha
                        <input
                          type="password"
                          value={senhaExclusao}
                          onChange={(e) => setSenhaExclusao(e.target.value)}
                          placeholder="••••••••"
                          className="mt-1 w-full bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-red-500"
                        />
                      </label>
                    )}
                    {metodoLoginAtual() === 'google.com' && (
                      <p className="text-xs text-gray-400">Ao confirmar, o Google vai pedir para você entrar de novo e confirmar que é você.</p>
                    )}
                    {erroExclusao && <p className="text-red-400 text-xs">{erroExclusao}</p>}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={fecharExclusao}
                      disabled={excluindoConta}
                      className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 font-bold p-3 rounded-xl text-sm disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={handleExcluirConta}
                      disabled={
                        excluindoConta
                        || textoExclusao.trim().toUpperCase() !== 'EXCLUIR'
                        || (metodoLoginAtual() === 'password' && !senhaExclusao)
                      }
                      className="flex-1 bg-red-500 text-white font-bold p-3 rounded-xl text-sm disabled:opacity-40 flex items-center justify-center gap-2"
                    >
                      {excluindoConta ? (
                        <><LoaderCircle className="icone animate-spin" aria-hidden="true" /> Excluindo...</>
                      ) : (
                        'Excluir para sempre'
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tutorial "Como funciona" (reabre o onboarding) */}
      {mostrarTutorial && <Tutorial aberto={mostrarTutorial} onFechar={() => setMostrarTutorial(false)} />}

      {/* Modal "Personalizar perfil" — edita os itens comprados na Loja e
          o nickname sem sair do Perfil. Cada categoria lista SÓ os itens
          já comprados; tocar num item equipa na hora (mesmo caminho da
          Loja). Categoria vazia mostra o aviso e um atalho para a Loja. */}
      {menuPersonalizar && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] overflow-y-auto overscroll-contain rolagem-toque bg-black/70"
          onClick={() => setMenuPersonalizar(false)}
        >
          <div className="min-h-full flex justify-center p-4 pb-6">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Personalizar perfil"
            className="m-auto bg-cardBg border border-gray-800 rounded-2xl w-full max-w-md p-3 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-brand text-base flex items-center gap-2">
                <WandSparkles className="icone" aria-hidden="true" /> Personalizar perfil
              </h3>
              <button
                type="button"
                onClick={() => setMenuPersonalizar(false)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-full bg-gray-900 border border-gray-700 text-gray-300 flex items-center justify-center hover:border-brand"
              >
                <X className="icone" aria-hidden="true" />
              </button>
            </div>

            {/* Nickname — mesmo fluxo da seção "Nickname" do Perfil */}
            <div className="space-y-2">
              <h4 className="font-bold text-white text-sm">Nickname</h4>
              {!editandoNick ? (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-white font-bold truncate">@{usuarioDados?.nickname || 'atleta'}</p>
                  <button
                    onClick={() => { setNovoNick(usuarioDados?.nickname || ''); setErroNick(''); setEditandoNick(true) }}
                    className="shrink-0 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-xs font-bold text-gray-200 hover:border-brand transition-colors"
                  >
                    Trocar nickname
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={novoNick}
                      onChange={(e) => setNovoNick(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') handleSalvarNickname() }}
                      placeholder="novo_nickname"
                      maxLength={20}
                      autoCapitalize="off"
                      autoCorrect="off"
                      className="flex-1 min-w-0 bg-gray-900 border border-gray-700 px-3 py-2 rounded-lg text-xs text-white focus:outline-none focus:border-brand"
                    />
                    <button
                      onClick={handleSalvarNickname}
                      disabled={salvandoNick}
                      className="bg-brand text-black font-bold px-4 py-2 rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
                    >
                      {salvandoNick ? 'Salvando...' : 'Salvar'}
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-500">3 a 20 caracteres, só letras, números e underscore (_).</p>
                  {erroNick && <p className="text-[11px] text-red-400">{erroNick}</p>}
                  <button
                    onClick={() => setEditandoNick(false)}
                    className="text-[11px] text-gray-400 underline hover:text-white"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>

            {/* Itens comprados, por categoria equipável */}
            {TIPOS_EQUIPAVEIS.map((tipo) => {
              const comprados = compradosPorTipo(tipo)
              const equipado = itemEquipadoPorTipo(usuarioDados, tipo)
              return (
                <div key={tipo} className="space-y-1.5 pt-2 border-t border-gray-800/80">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-white text-sm">{TIPOS_ITEM[tipo]}</h4>
                    <span className="text-[11px] text-gray-500 truncate">
                      {equipado ? `Equipado: ${equipado.nome}` : 'Nenhum equipado'}
                    </span>
                  </div>
                  {comprados.length === 0 && !equipado ? (
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[11px] text-gray-500">Nenhum item comprado ainda.</p>
                      <button
                        onClick={() => { setMenuPersonalizar(false); onNavigate && onNavigate('loja') }}
                        className="shrink-0 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-xs font-bold text-gray-200 hover:border-brand transition-colors"
                      >
                        Ver na Loja
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {/* "Deixar sem nada": volta ao original do tipo
                          (título do nível, sem moldura, tema verde,
                          banner sólido, nick branco). Mostra "Em uso"
                          quando nada está equipado. */}
                      <button
                        type="button"
                        onClick={() => handleDesequiparNoMenu(tipo)}
                        disabled={equipandoId === `sem-nada-${tipo}`}
                        className="w-full flex items-center gap-3 bg-gray-900/50 border border-gray-800 rounded-lg px-2.5 py-1.5 text-left hover:border-brand transition-colors disabled:opacity-60"
                      >
                        <span className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center bg-gray-800 text-gray-400">
                          <Ban className="icone text-[11px]" aria-hidden="true" />
                        </span>
                        <span className="flex-1 min-w-0 text-xs font-bold text-white">
                          <span className="block truncate">{ROTULO_ORIGINAL[tipo].nome}</span>
                          <span className="block text-[10px] font-normal text-gray-500 truncate">{ROTULO_ORIGINAL[tipo].detalhe}</span>
                        </span>
                        {!equipado ? (
                          <span className="text-[11px] font-bold text-brand flex items-center gap-1 shrink-0">
                            <Check className="icone" aria-hidden="true" /> Em uso
                          </span>
                        ) : equipandoId === `sem-nada-${tipo}` ? (
                          <span className="text-[11px] text-gray-400 shrink-0">Removendo...</span>
                        ) : (
                          <span className="text-[11px] font-bold text-gray-400 shrink-0">Usar</span>
                        )}
                      </button>
                      {comprados.map((item) => {
                        const estaEquipado = equipado?.id === item.id
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleEquiparNoMenu(item)}
                            disabled={equipandoId === item.id}
                            className="w-full flex items-center gap-3 bg-gray-900/50 border border-gray-800 rounded-lg px-2.5 py-1.5 text-left hover:border-brand transition-colors disabled:opacity-60"
                          >
                            {previaItem(item)}
                            <span className="flex-1 min-w-0 text-xs font-bold text-white truncate">{item.nome}</span>
                            {estaEquipado ? (
                              <span className="text-[11px] font-bold text-brand flex items-center gap-1 shrink-0">
                                <Check className="icone" aria-hidden="true" /> Equipado
                              </span>
                            ) : equipandoId === item.id ? (
                              <span className="text-[11px] text-gray-400 shrink-0">Equipando...</span>
                            ) : (
                              <span className="text-[11px] font-bold text-gray-400 shrink-0">Equipar</span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          </div>
        </div>
      )}
    </section>
  )
}
