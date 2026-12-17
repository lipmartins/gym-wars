// Mapa central de rotas do Gym Wars.
//
// A navegação interna continua usando os nomes históricos das telas
// ('home', 'treinos', 'grupos', 'perfil-publico' etc.) via onNavigate;
// este módulo traduz esses nomes para URLs em português e faz o caminho
// inverso ao abrir um link, atualizar a página ou usar Voltar/Avançar.
//
// Solução própria e leve, sem dependência nova: o app já tinha uma
// navegação central única (App.handleNavigate) e contextos pequenos,
// então um roteador completo só adicionaria risco de regressão.

export const ROTAS_POR_TELA = {
  home: '/inicio',
  treinos: '/treino',
  ranking: '/ranking',
  perfil: '/perfil',
  'perfil-publico': '/perfil-publico',
  amigos: '/amigos',
  grupos: '/amigos?aba=clas',
  chat: '/chat',
  assistente: '/assistente',
  calendario: '/calendario',
  fotos: '/fotos',
  metas: '/metas',
  evolucao: '/treino?aba=evolucao',
  conquistas: '/conquistas',
  desafios: '/desafios',
  recordes: '/recordes',
  duelos: '/duelos',
  loja: '/loja',
  convite: '/convite',
  admin: '/admin',
  entrar: '/entrar',
  // Documentos legais públicos (17 dez 2026): acessíveis sem login,
  // com link compartilhável direto.
  privacidade: '/privacidade',
  termos: '/termos',
}

const ALIASES_TELA = {
  inicio: 'home',
  home: 'home',
  treino: 'treinos',
  treinos: 'treinos',
  clas: 'grupos',
  grupos: 'grupos',
}

const TELA_POR_CAMINHO = {
  '/': 'home',
  '/inicio': 'home',
  '/home': 'home',
  '/treino': 'treinos',
  '/treinos': 'treinos',
  '/ranking': 'ranking',
  '/perfil': 'perfil',
  '/amigos': 'amigos',
  '/clas': 'grupos',
  '/grupos': 'grupos',
  '/assistente': 'assistente',
  '/calendario': 'calendario',
  '/fotos': 'fotos',
  '/metas': 'metas',
  '/evolucao': 'evolucao',
  '/conquistas': 'conquistas',
  '/desafios': 'desafios',
  '/recordes': 'recordes',
  '/duelos': 'duelos',
  '/loja': 'loja',
  '/convite': 'convite',
  '/admin': 'admin',
  '/entrar': 'entrar',
  '/privacidade': 'privacidade',
  '/termos': 'termos',
}

const ABAS_AMIGOS = ['feed', 'amigos', 'clas']
const ABAS_TREINO = ['treino', 'dieta', 'evolucao']
const RESULTADOS_PAGAMENTO = ['sucesso', 'falha', 'pendente']
const ORIGENS_VALIDAS = new Set([
  'home',
  'treinos',
  'ranking',
  'perfil',
  'amigos',
  'grupos',
  'assistente',
  'calendario',
  'fotos',
  'metas',
  'evolucao',
  'conquistas',
  'desafios',
  'recordes',
  'duelos',
  'loja',
  'convite',
])

export function normalizarTela(tela) {
  if (!tela || typeof tela !== 'string') return null
  const normalizada = ALIASES_TELA[tela] || tela
  return ROTAS_POR_TELA[normalizada] ? normalizada : null
}

function normalizarNickname(valor) {
  return String(valor || '').replace(/@/g, '').trim().toLowerCase()
}

function idValido(valor) {
  return (
    typeof valor === 'string' &&
    valor.length > 0 &&
    valor.length <= 160 &&
    [...valor].every((caractere) => {
      const codigo = caractere.codePointAt(0)
      return codigo > 31 && codigo !== 127
    })
  )
}

function segmentosDoCaminho(pathname) {
  const bruto = String(pathname || '/')
  const semDuplicadas = bruto.replace(/\/{2,}/g, '/')
  const comBarra = semDuplicadas.startsWith('/') ? semDuplicadas : `/${semDuplicadas}`
  const semFinal = comBarra.length > 1 ? comBarra.replace(/\/+$/, '') : comBarra
  if (semFinal === '/') return { caminho: '/', segmentos: [] }
  return {
    caminho: semFinal,
    segmentos: semFinal.slice(1).split('/'),
  }
}

function decodificarSegmento(segmento) {
  try {
    return decodeURIComponent(segmento)
  } catch {
    return null
  }
}

function montarUrl(caminho, params) {
  const busca = params.toString()
  return busca ? `${caminho}?${busca}` : caminho
}

function resultadoRota({
  tela,
  contexto = null,
  caminho,
  params,
  pathnameOriginal,
  buscaOriginal,
  publica = false,
}) {
  const urlCanonica = montarUrl(caminho, params)
  const urlOriginal = `${pathnameOriginal || '/'}${buscaOriginal || ''}`
  return {
    tipo: 'tela',
    tela,
    contexto,
    caminho,
    busca: params.toString() ? `?${params.toString()}` : '',
    urlCanonica,
    precisaRedirecionar: urlCanonica !== urlOriginal,
    publica,
  }
}

function resultadoNaoEncontrada(pathnameOriginal, buscaOriginal) {
  return {
    tipo: 'nao-encontrada',
    tela: null,
    contexto: null,
    caminho: pathnameOriginal || '/',
    busca: buscaOriginal || '',
    urlCanonica: `${pathnameOriginal || '/'}${buscaOriginal || ''}`,
    precisaRedirecionar: false,
    publica: true,
  }
}

// Constrói a URL de uma tela interna, incluindo o contexto mínimo para
// atualizar a página e continuar na mesma conversa/perfil/aba.
export function construirCaminho(telaBruta, contexto = null) {
  const tela = normalizarTela(telaBruta)
  if (!tela) return null

  if (tela === 'perfil-publico') {
    const params = new URLSearchParams()
    if (contexto?.origem && ORIGENS_VALIDAS.has(contexto.origem)) {
      params.set('origem', contexto.origem)
    }
    if (contexto?.nickname) {
      const nick = normalizarNickname(contexto.nickname)
      if (!nick) return null
      return montarUrl(`/perfil/${encodeURIComponent(nick)}`, params)
    }
    if (idValido(contexto?.id)) {
      return montarUrl(`/perfil-publico/${encodeURIComponent(contexto.id)}`, params)
    }
    return null
  }

  if (tela === 'chat') {
    const tipo = contexto?.tipo
    if ((tipo === 'privado' || tipo === 'grupo') && idValido(contexto?.id)) {
      return `/chat/${tipo}/${encodeURIComponent(contexto.id)}`
    }
    // /chat sem conversa não tem o que mostrar: a entrada natural é a
    // lista de amigos (a conversa abre ao tocar no amigo; a aba
    // Mensagens saiu em 17 dez 2026).
    return '/amigos'
  }

  // Clãs viraram aba dentro de Amigos (17 dez 2026): o nome de tela
  // histórico 'grupos' continua aceito e cai em Amigos já com a aba
  // Clãs aberta; links antigos /clas e /grupos redirecionam para cá.
  if (tela === 'grupos') return '/amigos?aba=clas'

  if (tela === 'amigos') {
    const aba = ABAS_AMIGOS.includes(contexto?.abaAmigos)
      ? contexto.abaAmigos
      : 'amigos'
    return aba === 'amigos' ? '/amigos' : `/amigos?aba=${aba}`
  }

  // Evolução virou aba dentro do Treino (17 dez 2026): o nome de tela
  // histórico 'evolucao' continua aceito e cai no Treino já com a aba
  // Evolução aberta; links antigos /evolucao redirecionam para cá.
  if (tela === 'evolucao') return '/treino?aba=evolucao'

  if (tela === 'treinos') {
    const aba = ABAS_TREINO.includes(contexto?.abaTreino)
      ? contexto.abaTreino
      : 'treino'
    return aba === 'treino' ? '/treino' : `/treino?aba=${aba}`
  }

  return ROTAS_POR_TELA[tela]
}

// Interpreta pathname + search atuais. Também reconhece os formatos
// antigos já divulgados:
// - /?ref=<nickname>                    convite com recompensa
// - /perfil/<nickname> e ?perfil=<nick> perfil compartilhável
// - /?pagamento=sucesso|falha|pendente  retorno antigo do Mercado Pago
// - ?mode=resetPassword|verifyEmail     links de ação do Firebase Auth
//   (o parâmetro é preservado; quem trata é AuthScreen/AuthContext)
export function analisarLocalizacao(pathname, busca) {
  const pathnameOriginal = pathname || '/'
  const buscaOriginal = busca || ''
  const params = new URLSearchParams(buscaOriginal)
  const { caminho, segmentos } = segmentosDoCaminho(pathnameOriginal)
  const caminhoMinusculo = caminho.toLowerCase()

  // Link antigo de perfil por query (?perfil=<nick>): vira a URL
  // canônica /perfil/<nick>, preservando os demais parâmetros (ex.: ref).
  const nickQuery = normalizarNickname(params.get('perfil'))
  if (nickQuery) {
    params.delete('perfil')
    const origem = params.get('origem')
    if (origem && !ORIGENS_VALIDAS.has(origem)) params.delete('origem')
    return resultadoRota({
      tela: 'perfil-publico',
      contexto: {
        nickname: nickQuery,
        origem: ORIGENS_VALIDAS.has(origem) ? origem : 'home',
      },
      caminho: `/perfil/${encodeURIComponent(nickQuery)}`,
      params,
      pathnameOriginal,
      buscaOriginal,
      publica: true,
    })
  }
  if (params.has('perfil')) params.delete('perfil')

  // Retorno antigo do Mercado Pago na raiz: a Loja é quem exibe o aviso,
  // então o destino canônico é /loja?pagamento=... (links novos já
  // nascem assim; ver api/criar-pagamento-moedas.js).
  const pagamento = params.get('pagamento')
  if (
    pagamento &&
    RESULTADOS_PAGAMENTO.includes(pagamento) &&
    ['/', '/inicio', '/home', '/loja'].includes(caminhoMinusculo)
  ) {
    return resultadoRota({
      tela: 'loja',
      caminho: '/loja',
      params,
      pathnameOriginal,
      buscaOriginal,
    })
  }
  if (pagamento && !RESULTADOS_PAGAMENTO.includes(pagamento)) {
    params.delete('pagamento')
  }

  // Perfil público compartilhável: /perfil/<nickname>
  if (segmentos.length === 2 && segmentos[0].toLowerCase() === 'perfil') {
    const nickBruto = decodificarSegmento(segmentos[1])
    const nick = normalizarNickname(nickBruto)
    if (!nick) return resultadoNaoEncontrada(pathnameOriginal, buscaOriginal)
    const origem = params.get('origem')
    if (origem && !ORIGENS_VALIDAS.has(origem)) params.delete('origem')
    return resultadoRota({
      tela: 'perfil-publico',
      contexto: {
        nickname: nick,
        origem: ORIGENS_VALIDAS.has(origem) ? origem : 'home',
      },
      caminho: `/perfil/${encodeURIComponent(nick)}`,
      params,
      pathnameOriginal,
      buscaOriginal,
      publica: true,
    })
  }

  // Perfil público interno por uid: /perfil-publico/<uid>?origem=...
  if (segmentos.length === 2 && segmentos[0].toLowerCase() === 'perfil-publico') {
    const id = decodificarSegmento(segmentos[1])
    if (!idValido(id)) return resultadoNaoEncontrada(pathnameOriginal, buscaOriginal)
    const origem = params.get('origem')
    if (origem && !ORIGENS_VALIDAS.has(origem)) params.delete('origem')
    params.delete('id')
    return resultadoRota({
      tela: 'perfil-publico',
      contexto: {
        id,
        origem: ORIGENS_VALIDAS.has(origem) ? origem : 'ranking',
      },
      caminho: `/perfil-publico/${encodeURIComponent(id)}`,
      params,
      pathnameOriginal,
      buscaOriginal,
    })
  }
  if (caminhoMinusculo === '/perfil-publico') {
    // Forma por query, aceita como alias: /perfil-publico?id=<uid>
    const id = params.get('id')
    if (idValido(id)) {
      const origem = params.get('origem')
      if (origem && !ORIGENS_VALIDAS.has(origem)) params.delete('origem')
      params.delete('id')
      return resultadoRota({
        tela: 'perfil-publico',
        contexto: {
          id,
          origem: ORIGENS_VALIDAS.has(origem) ? origem : 'ranking',
        },
        caminho: `/perfil-publico/${encodeURIComponent(id)}`,
        params,
        pathnameOriginal,
        buscaOriginal,
      })
    }
    return resultadoNaoEncontrada(pathnameOriginal, buscaOriginal)
  }

  // Chat específico: /chat/privado/<uid> ou /chat/grupo/<idDoCla>
  if (segmentos.length === 3 && segmentos[0].toLowerCase() === 'chat') {
    const tipo = segmentos[1].toLowerCase()
    const id = decodificarSegmento(segmentos[2])
    if ((tipo !== 'privado' && tipo !== 'grupo') || !idValido(id)) {
      return resultadoNaoEncontrada(pathnameOriginal, buscaOriginal)
    }
    params.delete('tipo')
    params.delete('id')
    return resultadoRota({
      tela: 'chat',
      contexto: { tipo, id, nome: null },
      caminho: `/chat/${tipo}/${encodeURIComponent(id)}`,
      params,
      pathnameOriginal,
      buscaOriginal,
    })
  }
  if (caminhoMinusculo === '/chat') {
    // Alias por query (/chat?tipo=privado&id=...) ou entrada sem
    // conversa, que cai na lista de conversas.
    const tipo = params.get('tipo')
    const id = params.get('id')
    if ((tipo === 'privado' || tipo === 'grupo') && idValido(id)) {
      params.delete('tipo')
      params.delete('id')
      return resultadoRota({
        tela: 'chat',
        contexto: { tipo, id, nome: null },
        caminho: `/chat/${tipo}/${encodeURIComponent(id)}`,
        params,
        pathnameOriginal,
        buscaOriginal,
      })
    }
    params.delete('tipo')
    params.delete('id')
    params.delete('aba')
    return resultadoRota({
      tela: 'amigos',
      contexto: { abaAmigos: 'amigos' },
      caminho: '/amigos',
      params,
      pathnameOriginal,
      buscaOriginal,
    })
  }

  const tela = TELA_POR_CAMINHO[caminhoMinusculo]
  if (!tela) return resultadoNaoEncontrada(pathnameOriginal, buscaOriginal)

  // Links antigos /clas e /grupos: redirecionam para Amigos com a aba
  // Clãs aberta (a tela não existe mais sozinha).
  if (tela === 'grupos') {
    params.delete('aba')
    params.set('aba', 'clas')
    return resultadoRota({
      tela: 'amigos',
      contexto: { abaAmigos: 'clas' },
      caminho: '/amigos',
      params,
      pathnameOriginal,
      buscaOriginal,
    })
  }

  // Link antigo /evolucao: redireciona para o Treino com a aba
  // Evolução aberta (a tela não existe mais sozinha).
  if (tela === 'evolucao') {
    params.delete('aba')
    params.set('aba', 'evolucao')
    return resultadoRota({
      tela: 'treinos',
      contexto: { abaTreino: 'evolucao' },
      caminho: '/treino',
      params,
      pathnameOriginal,
      buscaOriginal,
    })
  }

  let contexto = null
  if (tela === 'treinos') {
    const aba = params.get('aba')
    const abaValida = ABAS_TREINO.includes(aba) ? aba : 'treino'
    contexto = { abaTreino: abaValida }
    if (abaValida === 'treino') params.delete('aba')
    else params.set('aba', abaValida)
  }
  if (tela === 'amigos') {
    // Aba antiga 'chats' (Mensagens, removida) e qualquer valor
    // inválido caem na lista de amigos, a aba padrão.
    const aba = params.get('aba')
    const abaValida = ABAS_AMIGOS.includes(aba) ? aba : 'amigos'
    contexto = { abaAmigos: abaValida }
    if (abaValida === 'amigos') params.delete('aba')
    else params.set('aba', abaValida)
  }

  return resultadoRota({
    tela,
    contexto,
    caminho: ROTAS_POR_TELA[tela],
    params,
    pathnameOriginal,
    buscaOriginal,
    publica: tela === 'entrar' || tela === 'privacidade' || tela === 'termos',
  })
}

export function analisarUrlAtual() {
  return analisarLocalizacao(window.location.pathname, window.location.search)
}
