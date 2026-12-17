import React, { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import FaixaBanner from '../components/FaixaBanner'
import Avatar from '../components/Avatar'
import EstadoVazio from '../components/EstadoVazio'
import { useTravarRolagemFundo } from '../hooks/useTravarRolagemFundo'
import {
  ITENS_LOJA, CONJUNTOS_LOJA, buscarItemPorId, comprarItem,
  equiparItem, itemEquipadoPorTipo, corNickname, bannerEquipado,
  comprarConjunto, equiparConjunto, presentearItem, presentearConjunto,
  somaConjunto, economiaConjunto, comprarEscudo, PRECO_ESCUDO, MAX_ESCUDOS,
  itemDoDia, precoComDesconto, comprarItemComDesconto,
  abrirCaixaMisteriosa, PRECO_CAIXA_MISTERIOSA, sabadoSP, TIPOS_ITEM,
  figurinhasDaSemana, diasRestantesFigurinhas,
} from '../utils/loja'
import { calcularProgressoRPG } from '../lib/constants'
import { buscarUsuariosPorListaIds, nomeExibicao } from '../utils/firestoreHelpers'
import {
  PACOTES_MOEDAS_CLIENTE, SEM_PROMO, lerConfigLojaCliente, iniciarCompraMoedas,
  promoVigenteCliente, moedasComBonus, formatarPreco,
} from '../utils/moedas'
import { Check, Circle, Coins, Crown, Eye, Gift, Image, PackageOpen, Palette, RotateCcw, ShieldHalf, Smile, Store, Tag, Type } from 'lucide-react'
import Icone from '../components/Icone'

// Loja com XP: cosméticos (títulos, molduras de avatar, temas, banners,
// cores de nickname e figurinhas) comprados com moedas. As moedas são
// ganhas 1:1 com o XP — comprar NUNCA gasta o XP do ranking, só as moedas.
// Equipar é POR TIPO: título, moldura, tema, banner e cor de nick ficam
// equipados ao mesmo tempo, cada um no seu tipo.
const FILTROS = [
  { id: 'titulo', label: 'Títulos' },
  { id: 'moldura', label: 'Molduras' },
  { id: 'tema', label: 'Temas' },
  { id: 'banner', label: 'Banners' },
  { id: 'cor-nick', label: 'Cores de Nick' },
  { id: 'emote', label: 'Figurinhas' },
]

// Seções da loja, na ordem das abas. Cada seção agrupa os itens de um
// tipo, com título, ícone e quantidade. Não há aba "Todos": a loja abre
// na primeira seção e cada aba mostra só a seção dela.
const SECOES = [
  { id: 'banner', titulo: 'Banners', icone: Image, descricao: 'A faixa no topo do cartão do seu perfil.' },
  { id: 'titulo', titulo: 'Títulos', icone: Crown, descricao: 'O título exibido sob o seu nickname.' },
  { id: 'moldura', titulo: 'Molduras', icone: Circle, descricao: 'O anel colorido ao redor do seu avatar.' },
  { id: 'tema', titulo: 'Temas', icone: Palette, descricao: 'As cores de destaque do seu perfil.' },
  { id: 'cor-nick', titulo: 'Cores de Nick', icone: Type, descricao: 'A cor do seu @nickname no app.' },
  { id: 'emote', titulo: 'Figurinhas da Semana', icone: Smile, descricao: 'Figurinhas para enviar no chat. Renova toda segunda — quem compra fica com ela para sempre.' },
]

export default function LojaScreen({ onNavigate }) {
  const { user, usuarioDados } = useAuth()
  const { showToast } = useToast()
  // Sem aba "Todos": a loja abre na primeira seção (Banners).
  const [filtro, setFiltro] = useState('banner')
  const [comprandoId, setComprandoId] = useState(null)
  const [equipandoId, setEquipandoId] = useState(null)
  // Prévia: item sendo visualizado no modal (só estado local — ver a
  // prévia nunca compra, nunca equipa e nunca gasta moedas).
  const [previaItem, setPreviaItem] = useState(null)
  // Compra com confirmação: item/conjunto aguardando o "Confirmar".
  const [confirmacaoCompra, setConfirmacaoCompra] = useState(null) // { tipo: 'item'|'conjunto', item|conjunto }
  // Compra concluída: modal persistente. Item único já vem auto-equipado
  // (ver confirmarCompra); "Equipar agora" só aparece se o auto-equipar
  // falhou, ou para conjuntos. Inclui jaEquipado quando aplicável.
  const [compraConcluida, setCompraConcluida] = useState(null) // { tipo: 'item'|'conjunto', item|conjunto, jaEquipado? }

  const moedas = usuarioDados?.moedas || 0
  const escudos = usuarioDados?.escudos || 0
  // FUNC-2: compra de escudo de sequência (máx. 3 acumulados).
  const [comprandoEscudo, setComprandoEscudo] = useState(false)
  const comprados = useMemo(
    () => new Set(Array.isArray(usuarioDados?.itensComprados) ? usuarioDados.itensComprados : []),
    [usuarioDados]
  )
  // Equipados por tipo (título, moldura, tema, banner, cor de nick podem
  // estar equipados ao mesmo tempo, cada um no seu tipo).
  const equipadoPorTipo = (tipo) => itemEquipadoPorTipo(usuarioDados, tipo)
  const rpg = calcularProgressoRPG(usuarioDados?.xp || 0)
  // Título/moldura/banner/cor de nick atualmente equipados (base da prévia).
  const tituloAtual = equipadoPorTipo('titulo')?.nome || rpg.titulo
  const corTituloAtual = equipadoPorTipo('titulo')?.cor || null
  const molduraAtual = equipadoPorTipo('moldura')
  const bannerAtual = bannerEquipado(usuarioDados)
  const corNickAtual = corNickname(usuarioDados)
  // Presentear: item ou conjunto sendo presenteado (abre o seletor de amigos).
  const [presenteAlvo, setPresenteAlvo] = useState(null) // { tipo: 'item'|'conjunto', item|conjunto }
  const [amigosDetalhes, setAmigosDetalhes] = useState([])
  const [carregandoAmigos, setCarregandoAmigos] = useState(false)
  const [presenteandoUid, setPresenteandoUid] = useState(null)
  // Compra de moedas (Mercado Pago): config da promoção + pacote em compra.
  const [configLoja, setConfigLoja] = useState(SEM_PROMO)
  const [comprandoPacoteId, setComprandoPacoteId] = useState(null)
  const promoMoedas = promoVigenteCliente(configLoja)
  // FUNC-7: caixa misteriosa — item sorteado a revelar no modal.
  // Declarado aqui em cima (junto dos outros estados): o
  // useTravarRolagemFundo abaixo lê caixaRevelada, e um estado
  // declarado depois dele quebraria a Loja com erro de inicialização.
  const [abrindoCaixa, setAbrindoCaixa] = useState(false)
  const [caixaRevelada, setCaixaRevelada] = useState(null) // { item, jaEquipado }
  // Fase da abertura animada: null (fechado) | 'abrindo' (presente
  // tremendo, compra em andamento) | 'revelada' (item surgindo).
  const [caixaFase, setCaixaFase] = useState(null)

  // Peças de confete da revelação (posições/cores fixas por índice —
  // sem Math.random no render, para não remontar a cada re-render).
  const confetes = useMemo(() => {
    const cores = ['#fbbf24', '#a78bfa', '#34d399', '#f472b6', '#60a5fa', '#ffffff']
    return Array.from({ length: 22 }, (_, i) => ({
      id: i,
      cor: cores[i % cores.length],
      left: `${6 + ((i * 41) % 88)}%`,
      x: `${((i * 53) % 141) - 70}px`,
      rot: `${360 + ((i * 67) % 361)}deg`,
      delay: `${(i % 6) * 0.05}s`,
      redondo: i % 3 === 0,
    }))
  }, [])

  // Trava a rolagem da página de fundo enquanto qualquer modal da Loja
  // está aberto (prévia, confirmar compra, compra concluída, presentear):
  // sem isso, no iOS o gesto de rolar dentro do modal rola a Loja de
  // trás e o modal fica parado.
  useTravarRolagemFundo(Boolean(previaItem || confirmacaoCompra || compraConcluida || presenteAlvo || caixaFase))

  // Carrega a config da loja (promoção mensal) e trata o retorno do
  // pagamento: o Mercado Pago devolve o usuário com ?pagamento=sucesso |
  // falha | pendente. O parâmetro é limpo da URL depois de exibir o aviso.
  useEffect(() => {
    lerConfigLojaCliente().then(setConfigLoja).catch(() => {})
    const params = new URLSearchParams(window.location.search)
    const resultado = params.get('pagamento')
    if (!resultado) return
    if (resultado === 'sucesso') {
      // As moedas chegam via webhook (pode levar alguns segundos). Se o
      // saldo ainda não subiu, avise que está confirmando — o saldo atualiza
      // sozinho quando o webhook creditar (listener em tempo real).
      let pendente = null
      try { pendente = JSON.parse(sessionStorage.getItem('gw_compra_moedas') || 'null') } catch { pendente = null }
      sessionStorage.removeItem('gw_compra_moedas')
      const saldoAtual = usuarioDados?.moedas || 0
      const jaCreditou = pendente && saldoAtual >= (pendente.saldoAntes || 0) + (pendente.moedas || 0)
      if (jaCreditou) {
        showToast('Pagamento aprovado! Suas moedas já estão na conta.', 'success')
      } else {
        showToast('Pagamento aprovado! Estamos confirmando — as moedas entram na conta em instantes.', 'info')
      }
    } else if (resultado === 'pendente') {
      sessionStorage.removeItem('gw_compra_moedas')
      showToast('Pagamento pendente — quando o Mercado Pago confirmar, suas moedas entram na conta.', 'info')
    } else if (resultado === 'falha') {
      sessionStorage.removeItem('gw_compra_moedas')
      showToast('Pagamento não concluído. Você pode tentar novamente.', 'error')
    }
    const url = new URL(window.location.href)
    url.searchParams.delete('pagamento')
    // Preserva o estado do histórico (rotas/rolagem do App).
    window.history.replaceState(window.history.state, '', url.pathname + url.search)
    // Só na montagem: o aviso do retorno do pagamento é exibido uma vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Carrega os amigos (nome/nickname) quando o seletor de presente abre.
  useEffect(() => {
    if (!presenteAlvo || !usuarioDados?.amigos) return
    const ids = Array.isArray(usuarioDados.amigos) ? usuarioDados.amigos : []
    if (ids.length === 0) {
      setAmigosDetalhes([])
      return
    }
    let cancelado = false
    setCarregandoAmigos(true)
    buscarUsuariosPorListaIds(ids)
      .then((lista) => { if (!cancelado) setAmigosDetalhes(lista) })
      .catch((err) => console.error('Erro ao carregar amigos para presentear:', err))
      .finally(() => { if (!cancelado) setCarregandoAmigos(false) })
    return () => { cancelado = true }
  }, [presenteAlvo, usuarioDados?.amigos])

  const itensFiltrados = useMemo(
    () => ITENS_LOJA.filter((item) => item.tipo === filtro),
    [filtro]
  )

  // Seções visíveis conforme o filtro: só a seção da aba selecionada.
  const secoesVisiveis = useMemo(
    () => SECOES.filter((s) => s.id === filtro),
    [filtro]
  )
  // Itens agrupados por tipo, calculados uma vez (o catálogo é
  // estático — não refiltrar a cada render).
  const itensPorTipo = useMemo(() => {
    const mapa = {}
    for (const item of ITENS_LOJA) {
      if (!mapa[item.tipo]) mapa[item.tipo] = []
      mapa[item.tipo].push(item)
    }
    return mapa
  }, [])
  const itensDoTipo = (tipo) => itensPorTipo[tipo] || []

  // Oferta do dia / Exclusivos de Sábado: os hooks ficam ANTES do
  // retorno cedo de carregamento abaixo — depois dele, a ordem dos
  // hooks mudava quando usuarioDados chegava e o React derrubava a
  // tela ("Rendered more hooks than during the previous render").
  // FUNC-6: oferta do dia — item determinístico pela data local,
  // com contagem regressiva até a meia-noite (atualizada a cada minuto).
  const [agora, setAgora] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60000)
    return () => clearInterval(t)
  }, [])
  const itemDia = useMemo(() => itemDoDia(agora), [agora])
  const tempoAteMeiaNoite = () => {
    const fim = new Date(agora)
    fim.setHours(24, 0, 0, 0)
    const ms = Math.max(0, fim - agora)
    const h = Math.floor(ms / 3600000)
    const m = Math.floor((ms % 3600000) / 60000)
    return `${h}h ${m}min`
  }
  const jaTemItemDia = itemDia ? comprados.has(itemDia.id) : false
  // Exclusivos de Sábado: 12 itens novos só no sábado (horário de
  // Brasília). `agora` atualiza a cada minuto, então a vitrine entra e
  // sai sozinha na virada da meia-noite e a contagem anda junto.
  const exclusivos = useMemo(() => sabadoSP(agora), [agora])
  const tempoAteFimDoSabado = () => {
    const h = Math.floor(exclusivos.msAteMeiaNoite / 3600000)
    const m = Math.floor((exclusivos.msAteMeiaNoite % 3600000) / 60000)
    return `${h}h ${m}min`
  }
  // Enquanto o perfil não carrega, mostrar o carregamento em vez de
  // uma loja em branco (mesmo estado usado na Home).
  if (!usuarioDados) {
    return (
      <section className="space-y-5 fade-in">
        <p className="text-sm text-gray-400 text-center py-8 animate-pulse">A carregar seu perfil...</p>
      </section>
    )
  }

  // Comprar um item: abre o modal de confirmação antes de debitar
  // (nada é cobrado sem o usuário confirmar). Se faltarem moedas, o
  // botão continua clicável e avisa quantas faltam. O débito acontece
  // só em confirmarCompra().
  const handleComprar = (item) => {
    if (!user?.uid || comprandoId) return
    if (moedas < item.preco) {
      showToast(`Faltam ${item.preco - moedas} moedas para comprar ${item.nome}.`, 'error')
      return
    }
    setConfirmacaoCompra({ tipo: 'item', item })
  }

  // FUNC-6: comprar a oferta do dia — abre o mesmo fluxo de
  // confirmação, mas com o preço com desconto.
  const handleComprarOfertaDia = () => {
    if (!user?.uid || !itemDia || comprandoId) return
    if (jaTemItemDia) {
      showToast('Você já comprou este item.', 'error')
      return
    }
    const precoDesc = precoComDesconto(itemDia)
    if (moedas < precoDesc) {
      showToast(`Faltam ${precoDesc - moedas} moedas para comprar ${itemDia.nome}.`, 'error')
      return
    }
    setConfirmacaoCompra({ tipo: 'itemDesconto', item: itemDia })
  }

  // Confirmação da compra (modal): debita e abre o modal "Você
  // comprou X!" com a ação de equipar — nunca equipa sozinho.
  const confirmarCompra = async () => {
    if (!confirmacaoCompra || !user?.uid || comprandoId) return
    const alvo = confirmacaoCompra
    const id = alvo.tipo === 'conjunto' ? alvo.conjunto.id : alvo.item.id
    setComprandoId(id)
    try {
      const resultado = alvo.tipo === 'conjunto'
        ? await comprarConjunto(user.uid, alvo.conjunto)
        : alvo.tipo === 'itemDesconto'
          ? await comprarItemComDesconto(user.uid, alvo.item.id)
          : await comprarItem(user.uid, alvo.item)
      if (resultado.sucesso) {
        setConfirmacaoCompra(null)
        setPreviaItem(null)
        // Auto-equipa item único (menos figurinha, que não é equipável):
        // comprar um banner/título/moldura já troca o perfil na hora —
        // antes, era preciso tocar em "Equipar agora" e o perfil não
        // mudava sozinho. Conjuntos não são auto-equipados (trocariam
        // vários itens de uma vez) e continuam com "Equipar agora".
        let jaEquipado = false
        if ((alvo.tipo === 'item' || alvo.tipo === 'itemDesconto') && alvo.item.tipo !== 'emote') {
          const eq = await equiparItem(user.uid, alvo.item)
          jaEquipado = eq.sucesso
        }
        setCompraConcluida({ ...alvo, jaEquipado })
      } else if (resultado.jaComprado) {
        showToast(
          alvo.tipo === 'conjunto'
            ? 'Você já tem todos os itens deste conjunto.'
            : 'Você já comprou este item.',
          'error'
        )
        setConfirmacaoCompra(null)
      } else {
        showToast(resultado.erro || 'Não foi possível comprar.', 'error')
      }
    } finally {
      setComprandoId(null)
    }
  }

  // "Equipar agora" do modal pós-compra: equipa o item/conjunto
  // comprado e fecha o modal. Emotes não são equipáveis.
  const handleEquiparCompraConcluida = async () => {
    if (!compraConcluida) return
    if (compraConcluida.tipo === 'conjunto') {
      await handleEquiparConjunto(compraConcluida.conjunto)
    } else if (compraConcluida.item.tipo !== 'emote') {
      await handleEquipar(compraConcluida.item)
    }
    setCompraConcluida(null)
  }

  // FUNC-7: abrir a caixa misteriosa — sorteia um item que você ainda
  // não tem. A abertura é animada: o modal abre com o presente
  // tremendo enquanto a compra acontece (mínimo de ~1,6s de suspense)
  // e só então o item surge. Se a compra falhar, o modal fecha e o
  // erro aparece — sem comemoração falsa.
  const handleAbrirCaixa = async () => {
    if (!user?.uid || abrindoCaixa) return
    if (moedas < PRECO_CAIXA_MISTERIOSA) {
      showToast(`Faltam ${PRECO_CAIXA_MISTERIOSA - moedas} moedas para abrir a caixa.`, 'error')
      return
    }
    setAbrindoCaixa(true)
    setCaixaRevelada(null)
    setCaixaFase('abrindo')
    const inicio = Date.now()
    try {
      const resultado = await abrirCaixaMisteriosa(user.uid)
      const espera = Math.max(0, 1600 - (Date.now() - inicio))
      if (espera > 0) await new Promise((resolve) => setTimeout(resolve, espera))
      if (resultado.sucesso) {
        setCaixaRevelada({ item: resultado.item, jaEquipado: resultado.jaEquipado })
        setCaixaFase('revelada')
      } else {
        setCaixaFase(null)
        showToast(resultado.erro || 'Não foi possível abrir a caixa.', 'error')
      }
    } finally {
      setAbrindoCaixa(false)
    }
  }

  const fecharCaixa = () => {
    setCaixaFase(null)
    setCaixaRevelada(null)
  }

  // FUNC-2: compra de escudo — protege a sequência se você perder um
  // dia (o escudo é consumido no próximo check-in após o gap).
  const handleComprarEscudo = async () => {
    if (!user?.uid || comprandoEscudo) return
    if (escudos >= MAX_ESCUDOS) return
    if (moedas < PRECO_ESCUDO) {
      showToast(`Faltam ${PRECO_ESCUDO - moedas} moedas para comprar o escudo.`, 'error')
      return
    }
    setComprandoEscudo(true)
    try {
      const resultado = await comprarEscudo(user.uid)
      if (resultado.sucesso) {
        showToast('Escudo comprado! Sua sequência está protegida.', 'success')
      } else {
        showToast(resultado.erro || 'Não foi possível comprar o escudo.', 'error')
      }
    } finally {
      setComprandoEscudo(false)
    }
  }

  // Comprar moedas (Mercado Pago, Pix ou cartão): cria o pagamento no
  // servidor e redireciona para o checkout. O crédito das moedas é feito
  // pelo webhook do servidor, após a confirmação do pagamento.
  const handleComprarMoedas = async (pacote) => {
    if (!user?.uid || comprandoPacoteId) return
    setComprandoPacoteId(pacote.id)
    try {
      const url = await iniciarCompraMoedas(user, pacote.id)
      // Guarda o esperado para o aviso de retorno: se o saldo ainda não
      // subiu quando voltar, avisamos que está confirmando.
      try {
        sessionStorage.setItem('gw_compra_moedas', JSON.stringify({
          pacoteId: pacote.id,
          moedas: moedasComBonus(pacote, configLoja),
          saldoAntes: moedas,
        }))
      } catch { /* sem sessionStorage, o aviso de retorno é genérico */ }
      window.location.href = url
    } catch (err) {
      showToast(err.message || 'Não foi possível iniciar o pagamento.', 'error')
      setComprandoPacoteId(null)
    }
  }

  const handleEquipar = async (item) => {
    if (!user?.uid || equipandoId) return false
    setEquipandoId(item.id)
    try {
      const resultado = await equiparItem(user.uid, item)
      if (resultado.sucesso) {
        showToast(`${item.nome} equipado!`, 'success')
        return true
      } else {
        showToast(resultado.erro || 'Não foi possível equipar.', 'error')
      }
      return false
    } finally {
      setEquipandoId(null)
    }
  }

  // Comprar/equipar a partir da prévia: abre a confirmação; a prévia
  // só fecha quando a compra é confirmada (em confirmarCompra).
  const handleComprarDaPrevia = (item) => {
    handleComprar(item)
  }

  const handleEquiparDaPrevia = async (item) => {
    const ok = await handleEquipar(item)
    if (ok) setPreviaItem(null)
  }

  // --- Conjuntos ---
  const conjuntoComprado = (conjunto) =>
    Array.isArray(conjunto?.itens) && conjunto.itens.every((id) => comprados.has(id))

  const handleComprarConjunto = (conjunto) => {
    if (!user?.uid || comprandoId) return
    if (moedas < conjunto.preco) {
      showToast(`Faltam ${conjunto.preco - moedas} moedas para comprar o conjunto ${conjunto.nome}.`, 'error')
      return
    }
    setConfirmacaoCompra({ tipo: 'conjunto', conjunto })
  }

  const handleEquiparConjunto = async (conjunto) => {
    if (!user?.uid || equipandoId) return
    setEquipandoId(conjunto.id)
    try {
      const resultado = await equiparConjunto(user.uid, conjunto)
      if (resultado.sucesso) {
        showToast(`Conjunto ${conjunto.nome} equipado!`, 'success')
      } else {
        showToast(resultado.erro || 'Não foi possível equipar.', 'error')
      }
    } finally {
      setEquipandoId(null)
    }
  }

  // --- Presentear um amigo ---
  const handlePresentear = async (amigo) => {
    if (!user?.uid || !presenteAlvo || presenteandoUid) return
    setPresenteandoUid(amigo.id)
    try {
      const resultado = presenteAlvo.tipo === 'conjunto'
        ? await presentearConjunto(user.uid, amigo.id, presenteAlvo.conjunto)
        : await presentearItem(user.uid, amigo.id, presenteAlvo.item)
      if (resultado.sucesso) {
        const nomePresente = presenteAlvo.tipo === 'conjunto' ? presenteAlvo.conjunto.nome : presenteAlvo.item.nome
        showToast(`Você presenteou @${nomeExibicao(amigo)} com ${nomePresente}!`, 'success')
        setPresenteAlvo(null)
      } else {
        showToast(resultado.erro || 'Não foi possível enviar o presente.', 'error')
      }
    } finally {
      setPresenteandoUid(null)
    }
  }

  const renderBotao = (item) => {
    const jaComprado = comprados.has(item.id)
    const estaEquipado = equipadoPorTipo(item.tipo)?.id === item.id
    const ehEmote = item.tipo === 'emote'

    if (estaEquipado) {
      return (
        <span className="w-full bg-brand/15 border border-brand text-brand font-bold px-2 py-2 min-h-[36px] rounded-lg text-xs flex items-center justify-center gap-2 whitespace-nowrap">
          <Check className="icone" aria-hidden="true" /> Equipado
        </span>
      )
    }

    // Figurinha não é equipável: depois de comprada, é só usar no chat.
    if (jaComprado && ehEmote) {
      return (
        <span className="w-full bg-brand/15 border border-brand text-brand font-bold px-2 py-2 min-h-[36px] rounded-lg text-xs flex items-center justify-center gap-2 whitespace-nowrap">
          <Check className="icone" aria-hidden="true" /> Na sua coleção
        </span>
      )
    }

    if (jaComprado) {
      return (
        <button
          onClick={() => handleEquipar(item)}
          disabled={equipandoId === item.id}
          className="w-full bg-brand text-black font-bold px-2 py-2 min-h-[36px] rounded-lg text-xs hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
        >
          {equipandoId === item.id ? 'Equipando...' : 'Equipar'}
        </button>
      )
    }

    // Sem moedas, o botão continua clicável e avisa quantas faltam
    // (handleComprar) — nunca fica desabilitado sem explicação.
    return (
      <button
        onClick={() => handleComprar(item)}
        disabled={comprandoId === item.id}
        className="w-full bg-gray-900 border border-gray-700 font-bold px-2 py-2 min-h-[36px] rounded-lg text-xs text-white hover:border-brand transition-colors disabled:opacity-50 whitespace-nowrap"
      >
        {comprandoId === item.id
          ? 'Comprando...'
          : (
            <>
              <Coins className="icone text-brand" aria-hidden="true" /> Comprar • {item.preco.toLocaleString('pt-BR')}
            </>
          )}
      </button>
    )
  }

  // Botão "Presentear" de um item ou conjunto (abre o seletor de amigos).
  const renderBotaoPresentear = (alvo, larguraTotal = false) => (
    <button
      type="button"
      onClick={() => setPresenteAlvo(alvo)}
      className={`${larguraTotal ? 'w-full' : 'shrink-0'} bg-pink-500/10 border border-pink-500/40 text-pink-300 font-bold px-2 py-2 min-h-[36px] rounded-lg text-xs hover:bg-pink-500/20 transition-colors whitespace-nowrap`}
      title="Presentear um amigo"
    >
      <Gift className="icone" aria-hidden="true" /> Presentear
    </button>
  )

  // Cartão de um item da loja (comprar/equipar, prévia e presentear).
  // O tipo não é repetido no cartão: ele já aparece no título da seção.
  // Item exclusivo de sábado: selo dourado, rótulo do tipo (a seção
  // mistura os 6 tipos) e SEM botão de presentear.
  const renderCartaoItem = (item) => (
    <div
      key={item.id}
      className={`bg-cardBg p-4 rounded-xl border space-y-3 flex flex-col overflow-hidden ${item.exclusivoSabado ? 'border-amber-400/60' : 'border-gray-800'}`}
    >
      {item.exclusivoSabado && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[10px] font-bold text-black bg-amber-400 rounded-full px-2 py-0.5 whitespace-nowrap">
            ⭐ EXCLUSIVO DE SÁBADO
          </span>
          <span className="text-[10px] font-bold text-amber-300">
            {TIPOS_ITEM[item.tipo]}
          </span>
        </div>
      )}
      <div className="flex items-center gap-3">
        {item.imagem ? (
          <img
            src={item.miniatura || item.imagem}
            alt={item.nome}
            loading="lazy" decoding="async"
            width={item.miniatura ? 120 : undefined}
            height={item.miniatura ? 40 : undefined}
            className="w-14 h-14 rounded-lg object-cover object-right shrink-0 border border-gray-700"
          />
        ) : item.tipo === 'banner' && item.gradiente ? (
          // Banner só de gradiente: mini-faixa com o próprio gradiente
          // em vez do círculo de ícone genérico. Banner de sábado tem
          // um símbolo (emoji) sobre o degradê.
          <span
            className="w-14 h-14 rounded-lg shrink-0 border border-gray-700 flex items-center justify-center text-2xl"
            style={{ background: item.gradiente }}
            aria-hidden="true"
          >
            {item.simbolo || ''}
          </span>
        ) : item.tipo === 'moldura' ? (
          <Avatar photoURL={usuarioDados?.photoURL} nome={nomeExibicao(usuarioDados)} size="md" frame={item} />
        ) : item.tipo === 'emote' ? (
          <span className="w-14 h-14 rounded-full flex items-center justify-center text-3xl shrink-0 bg-gray-800/80">
            {item.icone}
          </span>
        ) : (
          <span
            className="w-14 h-14 rounded-full flex items-center justify-center text-xl shrink-0"
            style={{ backgroundColor: `${item.cor}22`, color: item.cor }}
          >
            <Icone nome={item.icone} />
          </span>
        )}
        <div className="min-w-0">
          <p className="font-bold text-white text-xs leading-tight line-clamp-2">{item.nome}</p>
        </div>
      </div>
      <p className="text-xs text-gray-400 flex-1">{item.descricao}</p>
      {item.tipo === 'tema' && (
        <p className="text-[11px] font-bold text-brand">
          Muda a cor do app inteiro.
        </p>
      )}
      <p className="text-xs font-bold text-brand">
        <Coins className="icone" aria-hidden="true" /> {item.preco} moedas
      </p>
      {/* Botões empilhados em largura total: no cartão estreito de 2 colunas
          o "Comprar" lado a lado com a "Prévia" não cabia e estourava a
          largura da tela (a loja ficava com rolagem lateral e a coluna da
          esquerda cortada). Empilhados, os três botões têm a mesma largura
          e ficam alinhados em todos os cartões. */}
      <div className="flex flex-col gap-2">
        {renderBotao(item)}
        <button
          type="button"
          onClick={() => setPreviaItem(item)}
          aria-label={`Ver prévia de ${item.nome}`}
          className="w-full bg-gray-900 border border-gray-700 text-gray-200 font-bold px-2 py-2 min-h-[36px] rounded-lg text-xs hover:border-brand transition-colors whitespace-nowrap"
        >
          <Eye className="icone" aria-hidden="true" /> Prévia
        </button>
      </div>
      {!item.exclusivoSabado && renderBotaoPresentear({ tipo: 'item', item }, true)}
    </div>
  )

  return (
    <section className="space-y-5 fade-in">
      {/* Cabeçalho + saldo */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold text-lg text-white flex items-center gap-2">
            <Store className="icone text-brand" aria-hidden="true" /> Loja
          </h2>
          {onNavigate && (
            <button
              onClick={() => onNavigate('perfil')}
              className="text-xs text-gray-400 underline hover:text-white py-2 px-1"
            >
              Voltar ao Perfil
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-brand">
            <Coins className="icone" aria-hidden="true" /> {moedas}
          </span>
          <span className="text-sm text-gray-400">moedas</span>
        </div>
        <p className="text-xs text-gray-400">
          Você ganha 1 moeda para cada 1 XP conquistado (treinos, metas e desafios).
        </p>
        <p className="text-xs text-brand font-bold flex items-center gap-2">
          <ShieldHalf className="icone" aria-hidden="true" />
          Comprar aqui NÃO gasta o seu XP — o ranking continua intacto. Só as moedas são gastas.
        </p>
      </div>

      {/* Exclusivos de Sábado: no sábado, a vitrine com os 12 itens
          novos do dia (só até meia-noite; quem compra fica com o item
          para sempre). Nos outros dias, só uma faixa discreta avisando. */}
      {exclusivos.ehSabado ? (
        <div className="space-y-3">
          <div className="bg-cardBg p-4 rounded-xl border border-amber-400/60 space-y-1">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                <span aria-hidden="true">⭐</span> Exclusivos de Sábado
              </h3>
              <span className="text-[11px] font-bold text-amber-300 whitespace-nowrap">
                Termina em {tempoAteFimDoSabado()}
              </span>
            </div>
            <p className="text-xs text-gray-400">
              12 itens novos, só hoje. Amanhã eles somem da loja — mas quem
              comprar fica com o item para sempre. Sábado que vem tem outros.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {exclusivos.itens.map((item) => renderCartaoItem(item))}
          </div>
        </div>
      ) : (
        <p className="text-xs text-gray-400 bg-cardBg border border-gray-800 rounded-xl px-4 py-3 flex items-center gap-2">
          <span aria-hidden="true">⭐</span>
          Todo sábado a loja tem 12 itens exclusivos, só naquele dia. Não perca o próximo!
        </p>
      )}

      {/* FUNC-6: Oferta do dia — card compacto no topo da Loja. */}
      {itemDia && (
        <div className="bg-cardBg p-4 rounded-xl border border-brand/40 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <Tag className="icone text-brand" aria-hidden="true" /> Oferta do dia
            </h3>
            <span className="text-[11px] text-gray-400 whitespace-nowrap">
              Nova oferta em {tempoAteMeiaNoite()}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {itemDia.tipo === 'emote' ? (
              <span className="w-12 h-12 rounded-full flex items-center justify-center text-2xl shrink-0 bg-gray-800/80">
                {itemDia.icone}
              </span>
            ) : (
              <span
                className="w-12 h-12 rounded-full flex items-center justify-center text-lg shrink-0"
                style={{ backgroundColor: `${itemDia.cor}22`, color: itemDia.cor }}
              >
                <Icone nome={itemDia.icone} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-bold text-white text-sm leading-tight">{itemDia.nome}</p>
              <p className="text-xs text-gray-400">
                <span className="line-through">{itemDia.preco} moedas</span>
                {' '}
                <span className="font-bold text-brand text-sm">{precoComDesconto(itemDia)} moedas</span>
                {' '}
                <span className="text-[11px] font-bold text-brand bg-brand/10 border border-brand/40 rounded-full px-2 py-0.5">-20%</span>
              </p>
            </div>
          </div>
          {jaTemItemDia ? (
            <span className="w-full bg-brand/15 border border-brand text-brand font-bold px-3 py-2 min-h-[36px] rounded-lg text-xs flex items-center justify-center gap-2">
              <Check className="icone" aria-hidden="true" /> Você já tem este item
            </span>
          ) : (
            <button
              onClick={handleComprarOfertaDia}
              disabled={comprandoId !== null}
              className="w-full bg-brand text-black font-bold px-3 py-2 min-h-[36px] rounded-lg text-xs hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
            >
              {comprandoId === itemDia.id ? 'Comprando...' : 'Comprar com desconto'}
            </button>
          )}
        </div>
      )}

      {/* FUNC-7: Caixa Misteriosa — card compacto no topo da Loja. */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-full flex items-center justify-center text-lg shrink-0 bg-purple-500/15 text-purple-400">
            <Gift className="icone" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-white text-sm leading-tight">Caixa Misteriosa</p>
            <p className="text-[11px] text-gray-400">Ganhe um item aleatório que você ainda não tem.</p>
          </div>
        </div>
        <button
          onClick={handleAbrirCaixa}
          disabled={abrindoCaixa}
          className="w-full bg-gray-900 border border-gray-700 font-bold px-3 py-2 min-h-[36px] rounded-lg text-xs text-white hover:border-brand transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          {abrindoCaixa
            ? 'Abrindo...'
            : (
              <>
                <Coins className="icone text-brand" aria-hidden="true" /> Abrir caixa • {PRECO_CAIXA_MISTERIOSA} moedas
              </>
            )}
        </button>
      </div>

      {/* FUNC-2: Escudo de sequência — card compacto no topo da Loja. */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-2">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-full flex items-center justify-center text-lg shrink-0 bg-sky-500/15 text-sky-400">
            <ShieldHalf className="icone" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-white text-sm leading-tight">Escudo de sequência</p>
            <p className="text-[11px] text-gray-400">Protege sua sequência se você perder um dia.</p>
          </div>
          <span className="text-[11px] font-bold text-sky-400 whitespace-nowrap">
            Você tem {escudos}
          </span>
        </div>
        {escudos >= MAX_ESCUDOS ? (
          <span className="w-full bg-gray-900 border border-gray-700 text-gray-400 font-bold px-3 py-2 min-h-[36px] rounded-lg text-xs flex items-center justify-center">
            Máximo de {MAX_ESCUDOS} escudos
          </span>
        ) : (
          <button
            onClick={handleComprarEscudo}
            disabled={comprandoEscudo}
            className="w-full bg-gray-900 border border-gray-700 font-bold px-3 py-2 min-h-[36px] rounded-lg text-xs text-white hover:border-brand transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {comprandoEscudo
              ? 'Comprando...'
              : (
                <>
                  <Coins className="icone text-brand" aria-hidden="true" /> Comprar • {PRECO_ESCUDO} moedas
                </>
              )}
          </button>
        )}
      </div>

      {/* Comprar moedas (Mercado Pago, Pix ou cartão): pacotes no topo da
          loja, sempre visíveis — sem a aba "Todos", não há mais filtro
          para ancorá-los. As moedas compradas NÃO são XP — o ranking
          continua intacto. */}
      <div className="space-y-3">
        <h3 className="font-bold text-sm text-white flex items-center gap-2">
          <Coins className="icone text-brand" aria-hidden="true" /> Comprar moedas
          {promoMoedas && (
            <span className="text-[11px] font-bold text-black bg-brand rounded-full px-2 py-1">
              Promoção: +{configLoja.promoBonusPercentual}% de bônus
            </span>
          )}
        </h3>
        <p className="text-xs text-gray-400">
          Pague por Pix ou cartão no Mercado Pago. As moedas entram na sua conta
          assim que o pagamento for confirmado.
          {promoMoedas && (
            <> Promoção do mês: nos {Math.max(...configLoja.promoDiasDoMes)} primeiros dias do mês, todos os pacotes dão +{configLoja.promoBonusPercentual}% de moedas.</>
          )}
        </p>
        <p className="text-xs text-brand bg-brand/10 border border-brand/30 rounded-lg px-3 py-2 flex items-start gap-2">
          <RotateCcw className="icone mt-0.5" aria-hidden="true" />
          Depois de pagar o Pix, toque em &ldquo;Voltar para o site&rdquo; na página do Mercado Pago para voltar ao app e ver suas moedas.
        </p>
        <div className="grid grid-cols-3 gap-2">
          {PACOTES_MOEDAS_CLIENTE.map((pacote) => {
            const moedasEntregues = moedasComBonus(pacote, configLoja)
            const bonus = moedasEntregues - pacote.moedas
            const melhorValor = pacote.id === 'pacote-5000'
            return (
              <div
                key={pacote.id}
                className={`bg-cardBg p-3 rounded-xl border space-y-2 flex flex-col items-center text-center ${melhorValor ? 'border-brand' : 'border-gray-800'}`}
              >
                {/* Espaço fixo para o selo: sem ele, o cartão do pacote
                    com "Melhor valor" ficava mais alto e o botão Comprar
                    desalinhado dos outros dois. */}
                <span className="h-5 flex items-center justify-center">
                  {melhorValor && (
                    <span className="text-[10px] font-bold text-black bg-brand rounded-full px-2 py-0.5">Melhor valor</span>
                  )}
                </span>
                <span className="text-lg font-bold text-brand">
                  <Coins className="icone" aria-hidden="true" /> {moedasEntregues.toLocaleString('pt-BR')}
                </span>
                {bonus > 0 && (
                  <span className="text-[11px] font-bold text-brand">
                    +{bonus.toLocaleString('pt-BR')} de bônus
                  </span>
                )}
                <span className="text-sm font-bold text-white">{formatarPreco(pacote.preco)}</span>
                <button
                  onClick={() => handleComprarMoedas(pacote)}
                  disabled={comprandoPacoteId !== null}
                  className="w-full bg-brand text-black font-bold px-3 py-2 min-h-[36px] rounded-lg text-xs hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                >
                  {comprandoPacoteId === pacote.id ? 'Abrindo...' : 'Comprar'}
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Filtros por tipo */}
      <div className="flex gap-2 flex-wrap">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFiltro(f.id)}
            className={`px-3 py-2.5 min-h-[40px] rounded-full text-xs font-bold border transition-colors ${
              filtro === f.id
                ? 'bg-brand text-black border-brand'
                : 'bg-cardBg text-gray-300 border-gray-800 hover:border-brand'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Itens agrupados por tipo: cada seção tem título, ícone e
          quantidade, e dentro dela a grade com os itens daquele tipo. */}
      {secoesVisiveis.map((secao) => {
        // Figurinhas renovam a cada semana: a aba mostra só as 6 da
        // semana atual (a coleção comprada continua no chat para
        // sempre, mesmo fora da vitrine).
        const itens = secao.id === 'emote' ? figurinhasDaSemana(agora) : itensDoTipo(secao.id)
        if (itens.length === 0) return null
        return (
          <div key={secao.id} className="space-y-3" id={`secao-${secao.id}`}>
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <secao.icone className="icone text-brand" aria-hidden="true" /> {secao.titulo}
              <span className="text-xs font-normal text-gray-400">({itens.length})</span>
              {secao.id === 'emote' && (
                <span className="text-[11px] font-bold text-brand bg-brand/10 border border-brand/40 rounded-full px-2 py-0.5 whitespace-nowrap">
                  {diasRestantesFigurinhas(agora) === 1
                    ? 'Último dia — renova amanhã'
                    : `Renova em ${diasRestantesFigurinhas(agora)} dias`}
                </span>
              )}
            </h3>
            <p className="text-xs text-gray-400">{secao.descricao}</p>
            <div className="grid grid-cols-2 gap-3">
              {itens.map((item) => renderCartaoItem(item))}
            </div>
          </div>
        )
      })}

      {itensFiltrados.length === 0 && (
        <EstadoVazio
          icone="store"
          titulo="Nenhum item nesta categoria."
          texto="Esta categoria está vazia por enquanto. Dê uma olhada nas outras abas da loja."
          acaoLabel="Ver banners"
          onAcao={() => setFiltro('banner')}
        />
      )}

      {/* Conjuntos combinando: vários itens por menos que a soma.
          Sempre visíveis no final da loja, em qualquer aba. */}
      <div className="space-y-3">
        <h3 className="font-bold text-sm text-white flex items-center gap-2">
          <PackageOpen className="icone text-brand" aria-hidden="true" /> Conjuntos
        </h3>
        <p className="text-xs text-gray-400">
          Título, moldura e tema combinando por um preço menor que a soma dos itens.
        </p>
        <div className="space-y-3">
          {CONJUNTOS_LOJA.map((conjunto) => {
            const jaTemTudo = conjuntoComprado(conjunto)
            const economia = economiaConjunto(conjunto)
            return (
              <div key={conjunto.id} className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
                <div className="flex items-center gap-3">
                  <span
                    className="w-12 h-12 rounded-full flex items-center justify-center text-lg shrink-0"
                    style={{ backgroundColor: `${conjunto.cor}22`, color: conjunto.cor }}
                  >
                    <Icone nome={conjunto.icone} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-white text-sm leading-tight">{conjunto.nome}</p>
                    <p className="text-[11px] text-gray-400">{conjunto.descricao}</p>
                  </div>
                  <span className="text-[11px] font-bold text-brand bg-brand/10 border border-brand/40 rounded-full px-2 py-1 whitespace-nowrap">
                    Economize {economia} moedas
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {conjunto.itens.map((id) => {
                    const item = buscarItemPorId(id)
                    if (!item) return null
                    return (
                      <span
                        key={id}
                        className={`text-[11px] font-bold px-2 py-1 rounded-full border ${comprados.has(id) ? 'bg-brand/10 border-brand/40 text-brand' : 'bg-gray-900 border-gray-700 text-gray-300'}`}
                      >
                        {comprados.has(id) ? '✓ ' : ''}{item.nome}
                      </span>
                    )
                  })}
                </div>
                <p className="text-xs text-gray-400">
                  <span className="line-through">{somaConjunto(conjunto)} moedas</span>
                  {' '}
                  <span className="font-bold text-brand text-sm">{conjunto.preco} moedas</span>
                </p>
                <div className="flex gap-2">
                  {jaTemTudo ? (
                    <button
                      onClick={() => handleEquiparConjunto(conjunto)}
                      disabled={equipandoId === conjunto.id}
                      className="flex-1 bg-brand text-black font-bold px-3 py-2 min-h-[36px] rounded-lg text-xs hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                    >
                      {equipandoId === conjunto.id ? 'Equipando...' : 'Equipar conjunto'}
                    </button>
                  ) : (
                    <button
                      onClick={() => handleComprarConjunto(conjunto)}
                      disabled={comprandoId === conjunto.id}
                      className="flex-1 bg-gray-900 border border-gray-700 font-bold px-3 py-2 min-h-[36px] rounded-lg text-xs text-white hover:border-brand transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      {comprandoId === conjunto.id
                        ? 'Comprando...'
                        : (
                          <>
                            <Coins className="icone text-brand" aria-hidden="true" /> Comprar conjunto • {conjunto.preco.toLocaleString('pt-BR')}
                          </>
                        )}
                    </button>
                  )}
                  {renderBotaoPresentear({ tipo: 'conjunto', conjunto })}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Modal de prévia: mostra como o perfil ficaria com o item equipado.
          Só estado local — não compra, não equipa e não gasta moedas. */}
      {previaItem && (
        <PreviaItem
          item={previaItem}
          usuarioDados={usuarioDados}
          rpg={rpg}
          tituloAtual={tituloAtual}
          corTituloAtual={corTituloAtual}
          molduraAtual={molduraAtual}
          bannerAtual={bannerAtual}
          corNickAtual={corNickAtual}
          moedas={moedas}
          jaComprado={comprados.has(previaItem.id)}
          estaEquipado={equipadoPorTipo(previaItem.tipo)?.id === previaItem.id}
          comprando={comprandoId === previaItem.id}
          equipando={equipandoId === previaItem.id}
          onFechar={() => setPreviaItem(null)}
          onComprar={() => handleComprarDaPrevia(previaItem)}
          onEquipar={() => handleEquiparDaPrevia(previaItem)}
        />
      )}

      {/* Modal de presentear: escolhe um amigo para receber o presente */}
      {presenteAlvo && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] overflow-y-auto overscroll-contain rolagem-toque bg-black/70"
          onClick={() => setPresenteAlvo(null)}
        >
          <div className="min-h-full flex justify-center p-4 pb-6">
          <div
            className="m-auto bg-cardBg border border-gray-800 rounded-2xl w-full max-w-sm p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold text-white text-sm">
                Presentear — {presenteAlvo.tipo === 'conjunto' ? presenteAlvo.conjunto.nome : presenteAlvo.item.nome}
              </h3>
              <button
                type="button"
                onClick={() => setPresenteAlvo(null)}
                aria-label="Fechar"
                className="text-gray-400 hover:text-white text-xl leading-none px-1"
              >
                ×
              </button>
            </div>
            <p className="text-xs text-gray-400">
              O preço ({presenteAlvo.tipo === 'conjunto' ? presenteAlvo.conjunto.preco : presenteAlvo.item.preco} moedas) sai das SUAS moedas e o item vai para o seu amigo. Ele recebe uma notificação.
            </p>
            {carregandoAmigos ? (
              <p className="text-sm text-gray-400 text-center py-4 animate-pulse">A carregar amigos...</p>
            ) : amigosDetalhes.length === 0 ? (
              <div className="text-center py-4 space-y-3">
                <p className="text-sm text-gray-400">
                  Você ainda não tem amigos para presentear. Adicione amigos na aba Amigos.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPresenteAlvo(null)
                    if (onNavigate) onNavigate('amigos', { abaAmigos: 'amigos' })
                  }}
                  className="bg-brand text-black font-bold px-4 py-3 min-h-[40px] rounded-lg text-xs hover:opacity-90"
                >
                  Ir para Amigos
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {amigosDetalhes.map((amigo) => (
                  <button
                    key={amigo.id}
                    onClick={() => handlePresentear(amigo)}
                    disabled={presenteandoUid === amigo.id}
                    className="w-full flex items-center gap-3 bg-gray-900 border border-gray-700 hover:border-pink-400 rounded-xl p-3 text-left transition-colors disabled:opacity-50"
                  >
                    <Avatar photoURL={amigo.photoURL} nome={nomeExibicao(amigo)} size="sm" frame={itemEquipadoPorTipo(amigo, 'moldura')} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-xs font-bold truncate" style={corNickname(amigo) ? { color: corNickname(amigo) } : { color: '#fff' }}>@{nomeExibicao(amigo)}</span>
                      <span className="block text-[10px] text-gray-400">Nível {calcularProgressoRPG(amigo.xp || 0).nivel}</span>
                    </span>
                    {presenteandoUid === amigo.id ? (
                      <span className="text-xs text-pink-300 font-bold">Enviando...</span>
                    ) : (
                      <Gift className="icone text-pink-300" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setPresenteAlvo(null)}
              className="w-full bg-gray-900 border border-gray-700 text-gray-200 font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs hover:border-gray-500"
            >
              Cancelar
            </button>
          </div>
          </div>
        </div>
      )}

      {/* Modal de confirmação de compra: nada é debitado sem o usuário
          confirmar aqui. Mesmo padrão do modal de presentear. */}
      {confirmacaoCompra && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] overflow-y-auto overscroll-contain rolagem-toque bg-black/70"
          onClick={() => setConfirmacaoCompra(null)}
        >
          <div className="min-h-full flex justify-center p-4 pb-6">
          <div
            className="m-auto bg-cardBg border border-gray-800 rounded-2xl w-full max-w-sm p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-white text-sm">Confirmar compra</h3>
            <p className="text-sm text-gray-200">
              Comprar{' '}
              <span className="font-bold text-white">
                {confirmacaoCompra.tipo === 'conjunto' ? confirmacaoCompra.conjunto.nome : confirmacaoCompra.item.nome}
              </span>
              {' '}por{' '}
              <span className="font-bold text-brand">
                {(confirmacaoCompra.tipo === 'conjunto'
                  ? confirmacaoCompra.conjunto.preco
                  : confirmacaoCompra.tipo === 'itemDesconto'
                    ? precoComDesconto(confirmacaoCompra.item)
                    : confirmacaoCompra.item.preco).toLocaleString('pt-BR')} moedas
              </span>
              ?
            </p>
            {confirmacaoCompra.tipo === 'itemDesconto' && (
              <p className="text-xs text-gray-400">
                Oferta do dia: preço normal{' '}
                <span className="line-through">{confirmacaoCompra.item.preco} moedas</span>
                {' '}com 20% de desconto.
              </p>
            )}
            <p className="text-xs text-gray-400">
              O valor sai das suas moedas. Seu XP não é gasto — o ranking continua intacto.
            </p>
            {confirmacaoCompra.tipo !== 'conjunto' && confirmacaoCompra.item.tipo === 'tema' && (
              <p className="text-[11px] font-bold text-brand">
                Ao comprar, o tema já é aplicado no app inteiro.
              </p>
            )}
            {confirmacaoCompra.tipo === 'conjunto' && confirmacaoCompra.conjunto.itens.some((id) => buscarItemPorId(id)?.tipo === 'tema') && (
              <p className="text-[11px] font-bold text-brand">
                Ao equipar o conjunto, o tema passa a valer no app inteiro.
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmacaoCompra(null)}
                className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs hover:border-gray-500"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarCompra}
                disabled={comprandoId !== null}
                className="flex-1 bg-brand text-black font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
              >
                {comprandoId !== null ? 'Comprando...' : 'Confirmar'}
              </button>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* Modal pós-compra: fica na tela até o usuário escolher — não é
          só um toast de 3s. Item único já vem auto-equipado (ver
          confirmarCompra); o botão "Equipar agora" só aparece se o
          auto-equipar falhou, ou para conjuntos. */}
      {compraConcluida && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] overflow-y-auto overscroll-contain rolagem-toque bg-black/70"
          onClick={() => setCompraConcluida(null)}
        >
          <div className="min-h-full flex justify-center p-4 pb-6">
          <div
            className="m-auto bg-cardBg border border-gray-800 rounded-2xl w-full max-w-sm p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <Check className="icone text-brand" aria-hidden="true" />
              Você comprou{' '}
              {compraConcluida.tipo === 'conjunto' ? compraConcluida.conjunto.nome : compraConcluida.item.nome}!
            </h3>
            <p className="text-xs text-gray-400">
              {(compraConcluida.tipo === 'item' || compraConcluida.tipo === 'itemDesconto') && compraConcluida.item.tipo === 'emote'
                ? 'A figurinha já está na sua coleção — é só usar no chat.'
                : compraConcluida.jaEquipado
                  ? 'Já está equipado no seu perfil!'
                  : 'Quer equipar agora ou deixar para depois?'}
            </p>
            <div className="flex gap-2">
              {compraConcluida.jaEquipado ? (
                <button
                  type="button"
                  onClick={() => { setCompraConcluida(null); onNavigate && onNavigate('perfil') }}
                  className="flex-1 bg-brand text-black font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs hover:opacity-90"
                >
                  Ver no perfil
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setCompraConcluida(null)}
                    className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs hover:border-gray-500"
                  >
                    Depois
                  </button>
                  {!((compraConcluida.tipo === 'item' || compraConcluida.tipo === 'itemDesconto') && compraConcluida.item.tipo === 'emote') && (
                    <button
                      type="button"
                      onClick={handleEquiparCompraConcluida}
                      disabled={equipandoId !== null}
                      className="flex-1 bg-brand text-black font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
                    >
                      {equipandoId !== null ? 'Equipando...' : 'Equipar agora'}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
          </div>
        </div>
      )}
      {/* FUNC-7: Modal da caixa misteriosa — abertura animada: o
          presente treme enquanto a compra acontece ('abrindo') e o
          item surge com raios e confete ('revelada'). Tocar fora só
          fecha depois da revelação. */}
      {caixaFase && (
        <div
          className="fixed inset-0 z-[60] h-[100dvh] overflow-y-auto overscroll-contain rolagem-toque bg-black/70"
          onClick={() => { if (caixaFase === 'revelada') fecharCaixa() }}
        >
          <div className="min-h-full flex justify-center p-4 pb-6">
          <div
            className="m-auto bg-cardBg border border-gray-800 rounded-2xl w-full max-w-sm p-5 space-y-4 text-center overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-white text-sm flex items-center justify-center gap-2">
              <Gift className="icone text-purple-400" aria-hidden="true" />
              {caixaFase === 'abrindo' ? 'Abrindo sua caixa...' : 'Você ganhou!'}
            </h3>

            {/* Palco da abertura */}
            <div className="relative h-52 flex items-center justify-center">
              {caixaFase === 'revelada' && <div className="raios-item" aria-hidden="true" />}
              <div
                className={`caixa-presente ${caixaFase === 'abrindo' ? 'caixa-abrindo' : ''}`}
                aria-hidden="true"
              >
                {caixaFase === 'abrindo' && <div className="caixa-brilho" />}
                <div className={`caixa-corpo ${caixaFase === 'revelada' ? 'caixa-sumindo' : ''}`} />
                <div className={`caixa-tampa ${caixaFase === 'revelada' ? 'caixa-tampa-voando' : ''}`} />
                <div className={`caixa-laco ${caixaFase === 'revelada' ? 'caixa-tampa-voando' : ''}`}>🎀</div>
              </div>
              {caixaFase === 'revelada' && caixaRevelada && (
                <>
                  {confetes.map((c) => (
                    <span
                      key={c.id}
                      className="confete-peca"
                      style={{
                        left: c.left,
                        backgroundColor: c.cor,
                        borderRadius: c.redondo ? '50%' : '2px',
                        '--confete-x': c.x,
                        '--confete-rot': c.rot,
                        animationDelay: c.delay,
                      }}
                      aria-hidden="true"
                    />
                  ))}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="item-surgindo" style={{ animationDelay: '0.15s' }}>
                      {caixaRevelada.item.tipo === 'emote' ? (
                        <span className="mx-auto w-24 h-24 rounded-full flex items-center justify-center text-6xl bg-gray-800/80 shadow-2xl">
                          {caixaRevelada.item.icone}
                        </span>
                      ) : caixaRevelada.item.tipo === 'banner' && caixaRevelada.item.imagem ? (
                        <img
                          src={caixaRevelada.item.imagem}
                          alt=""
                          className="mx-auto block w-56 h-24 object-cover rounded-xl border border-gray-700 shadow-2xl"
                        />
                      ) : caixaRevelada.item.tipo === 'banner' && caixaRevelada.item.gradiente ? (
                        <span
                          className="mx-auto block w-56 h-24 rounded-xl border border-gray-700 shadow-2xl"
                          style={{ background: caixaRevelada.item.gradiente }}
                          aria-hidden="true"
                        />
                      ) : (
                        <span
                          className="mx-auto w-24 h-24 rounded-full flex items-center justify-center text-4xl shadow-2xl"
                          style={{ backgroundColor: `${caixaRevelada.item.cor}22`, color: caixaRevelada.item.cor }}
                        >
                          <Icone nome={caixaRevelada.item.icone} />
                        </span>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {caixaFase === 'abrindo' ? (
              <p className="text-xs text-gray-400">Segura a emoção, o item já vem...</p>
            ) : caixaRevelada && (
              <>
                <p className="font-bold text-white texto-subindo" style={{ animationDelay: '0.35s' }}>
                  {caixaRevelada.item.nome}
                </p>
                <p className="text-xs text-gray-400 texto-subindo" style={{ animationDelay: '0.45s' }}>
                  {caixaRevelada.item.descricao}
                </p>
                <p className="text-xs font-bold text-brand texto-subindo" style={{ animationDelay: '0.55s' }}>
                  {caixaRevelada.item.tipo === 'emote'
                    ? 'A figurinha já está na sua coleção — é só usar no chat.'
                    : caixaRevelada.jaEquipado
                      ? 'Já está equipado!'
                      : 'O item já está na sua coleção.'}
                </p>
                <div className="flex gap-2 texto-subindo" style={{ animationDelay: '0.65s' }}>
                  <button
                    type="button"
                    onClick={fecharCaixa}
                    className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs hover:border-gray-500"
                  >
                    Fechar
                  </button>
                  {caixaRevelada.jaEquipado && (
                    <button
                      type="button"
                      onClick={() => { fecharCaixa(); onNavigate && onNavigate('perfil') }}
                      className="flex-1 bg-brand text-black font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs hover:opacity-90"
                    >
                      Ver no perfil
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
          </div>
        </div>
      )}
    </section>
  )
}

// Prévia de um item da loja: mock do cabeçalho do Perfil como ele ficaria
// com o item equipado. Equipar é POR TIPO, então a prévia só troca o item
// do mesmo tipo e mantém os outros equipados (título + moldura + banner +
// cor de nick podem estar juntos).
// - Título: o selo do título aparece sob o nickname, na cor do item.
// - Moldura: o avatar aparece com o anel do item.
// - Tema: o mock usa a cor do tema como destaque (borda do card, título,
//   barra de XP e botão) — igual ao app: equipar um tema muda a cor de
//   destaque do app inteiro (botões, barras de XP, título). A prévia é
//   só um mock, sem mudar nada fora do modal.
// - Banner: a faixa no topo do mock mostra o banner — ou a imagem
//   do banner, quando ele tiver uma (ex.: Banner Stickman). O banner
//   nunca é o fundo do cartão inteiro (era ele que deixava o cartão
//   todo verde e cobria o conteúdo).
// - Cor de nick: o @nickname do mock aparece na cor do item.
// - Figurinha: o mock mostra o emoji grande (não é equipável; depois de
//   comprada, é só usar no chat).
function PreviaItem({
  item,
  usuarioDados,
  rpg,
  tituloAtual,
  corTituloAtual,
  molduraAtual,
  bannerAtual,
  corNickAtual,
  moedas,
  jaComprado,
  estaEquipado,
  comprando,
  equipando,
  onFechar,
  onComprar,
  onEquipar,
}) {
  const ehTitulo = item.tipo === 'titulo'
  const ehMoldura = item.tipo === 'moldura'
  const ehTema = item.tipo === 'tema'
  const ehBanner = item.tipo === 'banner'
  const ehCorNick = item.tipo === 'cor-nick'
  const ehEmote = item.tipo === 'emote'

  const tituloPrevia = ehTitulo ? item.nome : tituloAtual
  const corTituloPrevia = ehTitulo ? item.cor : (ehTema ? item.cor : corTituloAtual)
  const molduraPrevia = ehMoldura ? item : molduraAtual
  const bannerPrevia = ehBanner ? item : bannerAtual
  const corNickPrevia = ehCorNick ? item.cor : corNickAtual
  // Cor de destaque do mock: a do tema na prévia de tema, verde padrão no
  // resto (o verde é o `brand` do app).
  const corDestaque = ehTema ? item.cor : '#00FF87'

  return (
    <div
      className="fixed inset-0 z-[60] h-[100dvh] overflow-y-auto overscroll-contain rolagem-toque bg-black/70"
      onClick={onFechar}
    >
      <div className="min-h-full flex justify-center p-4 pb-6">
      <div
        className="m-auto bg-cardBg border border-gray-800 rounded-2xl w-full max-w-sm p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-bold text-white text-sm">Prévia — {item.nome}</h3>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar prévia"
            className="text-gray-400 hover:text-white text-xl leading-none px-1"
          >
            ×
          </button>
        </div>

        <p className="text-xs text-gray-400">
          Assim ficaria o seu perfil com este item equipado. Ver a prévia não gasta moedas nem muda o item atual.
        </p>

        {ehEmote ? (
          // Figurinha: emoji grande, sem o cabeçalho do perfil.
          <div className="rounded-xl border border-gray-800 bg-gray-900/50 p-6 flex flex-col items-center gap-2">
            <span className="text-6xl leading-none">{item.icone}</span>
            <p className="text-xs text-gray-400 text-center">
              Depois de comprada, é só tocar no botão de figurinha no chat para enviar.
            </p>
          </div>
        ) : (
          // Mock do cabeçalho do Perfil — faixa do banner no topo,
          // igual ao Perfil real, e conteúdo abaixo em fundo sólido.
          // Espelha o cartão real do Perfil: avatar alinhado ao topo
          // junto ao nome, e Nível/XP em largura total abaixo (antes,
          // a barra de XP ficava presa dentro da coluna do texto e o
          // avatar flutuava no meio dela, desalinhado).
          <div
            className="rounded-xl border overflow-hidden"
            style={{ borderColor: `${corDestaque}66` }}
          >
            <FaixaBanner banner={bannerPrevia} />
            <div className="bg-cardBg p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="shrink-0">
                  <Avatar photoURL={usuarioDados?.photoURL} nome={nomeExibicao(usuarioDados)} size="lg" frame={molduraPrevia} />
                </div>
                <div className="flex-1 min-w-0">
                  <p
                    className="font-bold text-lg truncate"
                    style={corNickPrevia ? { color: corNickPrevia } : { color: '#fff' }}
                  >@{nomeExibicao(usuarioDados)}</p>
                  <span
                    className={`text-xs font-semibold ${corTituloPrevia ? '' : rpg.titleColor}`}
                    style={corTituloPrevia ? { color: corTituloPrevia } : undefined}
                  >
                    {tituloPrevia}
                  </span>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs text-gray-400 mb-1">
                  <span className="font-bold text-white">Nível {rpg.nivel}</span>
                  <span>{rpg.xpAtualNivel || 0}/{rpg.xpNecessarioNivel || 100} XP</span>
                </div>
                <div className="w-full bg-gray-800 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="h-full transition-all"
                    style={{ width: `${Math.min(100, rpg.pctNivel || 0)}%`, backgroundColor: corDestaque }}
                  ></div>
                </div>
              </div>
            </div>
          </div>
        )}

        {ehTema && (
          <p className="text-[11px] text-gray-500">
            Os temas mudam a cor de destaque do app inteiro (botões, barras de XP e título). Equipar aplica na hora — esta prévia mostra como fica, sem mudar nada ainda.
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onFechar}
            className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs hover:border-gray-500"
          >
            Fechar
          </button>
          {estaEquipado ? (
            <span className="flex-1 bg-brand/15 border border-brand text-brand font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs flex items-center justify-center gap-2">
              <Check className="icone" aria-hidden="true" /> Equipado
            </span>
          ) : jaComprado && ehEmote ? (
            <span className="flex-1 bg-brand/15 border border-brand text-brand font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs flex items-center justify-center gap-2">
              <Check className="icone" aria-hidden="true" /> Na sua coleção
            </span>
          ) : jaComprado ? (
            <button
              type="button"
              onClick={onEquipar}
              disabled={equipando}
              className="flex-1 font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs text-black hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: corDestaque }}
            >
              {equipando ? 'Equipando...' : 'Equipar'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onComprar}
              disabled={comprando}
              className="flex-1 font-bold px-3 py-3 min-h-[40px] rounded-lg text-xs text-black hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
              style={{ backgroundColor: corDestaque }}
            >
              {comprando
                ? 'Comprando...'
                : (
                  <>
                    <Coins className="icone" aria-hidden="true" /> Comprar • {item.preco.toLocaleString('pt-BR')}
                  </>
                )}
            </button>
          )}
        </div>
      </div>
      </div>
    </div>
  )
}
