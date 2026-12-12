import { db, auth } from '../firebase'
import {
  arrayUnion,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  where,
  updateDoc,
  deleteDoc,
  onSnapshot,
  orderBy,
  limit,
} from 'firebase/firestore'
import { buscarUsuariosPorListaIds, nomeExibicao } from './firestoreHelpers'
import { gerarIdConquistas, CONQUISTAS } from './rpg'
import { diasDaSemana, semanaId } from './desafios'
import { currentMonthKey } from '../lib/constants'

// Central de notificações do Gym Wars.
//
// Modelo de dados: subcoleção `users/{uid}/notificacoes`, um documento
// por notificação — o id do documento É a `chaveUnica` (dedupe
// determinístico, sem precisar ler a subcoleção do destinatário):
//   {
//     deUid: string,       // quem criou a notificação (uid de quem está
//                           // logado — a regra do Firestore confere)
//     tipo: 'convite_amizade' | 'convite_grupo' | 'ranking_ultrapassado'
//         | 'desafio_terminando' | 'conquista' | 'duelo' | 'geral' | 'mensagem',
//     titulo: string,        // título curto exibido na lista
//     texto: string,         // corpo da notificação
//     lida: boolean,
//     criadoEm: string,      // ISO (mesmo padrão do resto do app)
//     origemId: string|null, // id do objeto de origem (ex.: id da solicitação,
//                           // do grupo, da conquista ou do amigo)
//     chaveUnica: string,    // id do documento; nunca null (se não for
//                           // informada, uma chave de fallback é gerada)
//     rota: string|null,     // aba do App para abrir ao tocar (ex.: 'amigos')
//   }
//
// As notificações são criadas de duas formas:
//   1. Disparo direto com criarNotificacao() no momento do evento
//      (ver "Pontos de integração" no fim deste arquivo).
//   2. Derivação com sincronizarNotificacoesDerivadas(), que lê dados
//      que já existem no Firestore (convites pendentes, ranking,
//      conquistas, fim da semana) e cria as notificações que faltam.
//      A derivação é idempotente (chaveUnica) e roda no máximo uma
//      vez por sessão por usuário (ver _sincronizadoNestaSessao).
//      Notificações excluídas pelo usuário NÃO são recriadas: a
//      dispensa fica registrada em `users/{uid}.notificacoesDispensadas`
//      (tombstone, ver excluirNotificacao) e a derivação pula essas
//      chaves — sem isso, a notificação excluída voltava a aparecer
//      como não lida a cada entrada no app (bug 10/12/2026).

// Metadados por tipo: rótulo, cor do ícone e aba de destino ao tocar.
export const TIPOS_NOTIFICACAO = {
  convite_amizade: { rotulo: 'Convite de amizade', cor: 'text-sky-400', rota: 'amigos' },
  convite_grupo: { rotulo: 'Convite para clã', cor: 'text-emerald-400', rota: 'grupos' },
  ranking_ultrapassado: { rotulo: 'Ranking', cor: 'text-amber-400', rota: 'ranking' },
  desafio_terminando: { rotulo: 'Desafio semanal', cor: 'text-purple-400', rota: 'desafios' },
  conquista: { rotulo: 'Conquista desbloqueada', cor: 'text-yellow-400', rota: 'conquistas' },
  duelo: { rotulo: 'Duelo', cor: 'text-red-400', rota: 'duelos' },
  mensagem: { rotulo: 'Nova mensagem', cor: 'text-sky-400', rota: 'amigos' },
  // Só o admin recebe (criada pelo webhook do Mercado Pago no servidor).
  compra_moedas: { rotulo: 'Nova compra', cor: 'text-emerald-400', rota: 'perfil' },
  geral: { rotulo: 'Gym Wars', cor: 'text-brand', rota: null },
}

export function metadadosTipo(tipo) {
  return TIPOS_NOTIFICACAO[tipo] || TIPOS_NOTIFICACAO.geral
}

// Cria uma notificação na subcoleção do usuário.
// O id do documento É a chaveUnica (dedupe determinístico): gravar duas
// vezes com a mesma chave só reescreve o mesmo documento, sem precisar
// ler a subcoleção do destinatário antes — com as regras novas, só o
// dono pode ler a própria subcoleção, então a consulta antiga falhava
// e os convites paravam de chegar. Se `chaveUnica` não for informada,
// uma chave de fallback é gerada (a regra exige que ela nunca seja
// null). O campo `deUid` registra quem enviou, para a regra conferir
// o remetente. Devolve o id do documento criado (a chaveUnica).
// Nunca lança erro para quem chama.
//
// IMPORTANTE: se o documento já existir, NÃO reescreve nada — o
// `setDoc(..., { merge: true })` antigo zerava o campo `lida` de
// volta para `false` a cada recriação, e como as notificações
// derivadas (convite, desafio, ranking, conquista) usam chaves
// determinísticas recriadas a cada entrada no app, as notificações
// já lidas voltavam a aparecer como não lidas. Só cria o documento
// quando ele ainda não existe.
// AL-9 (scan 10/12/2026): limites de tamanho — `origemId` com no
// máximo 120 caracteres e `dados` com no máximo 120 caracteres
// serializados. Sem limite, um remetente podia gravar milhares de docs
// com `dados` de até 1 MB cada. Valores acima do limite são cortados
// (origemId) ou descartados (dados).
export const MAX_ORIGEM_ID_CHARS = 120
export const MAX_DADOS_CHARS = 120
// AL-9: throttle por remetente — no máximo 1 notificação do mesmo
// tipo/chave por minuto no cliente. Sem ele, com chaveUnica aleatória,
// dava para inundar a caixa da vítima com N notificações.
const THROTTLE_MS = 60 * 1000
const _ultimoEnvioPorChave = new Map()

function _dentroDoThrottle(deUid, tipo, chave) {
  const agora = Date.now()
  const chaveThrottle = `${deUid}:${tipo}:${chave}`
  const ultimo = _ultimoEnvioPorChave.get(chaveThrottle)
  if (ultimo && agora - ultimo < THROTTLE_MS) return true
  _ultimoEnvioPorChave.set(chaveThrottle, agora)
  // Limpeza: descarta entradas com mais de 1 minuto.
  for (const [k, t] of _ultimoEnvioPorChave) {
    if (agora - t >= THROTTLE_MS) _ultimoEnvioPorChave.delete(k)
  }
  return false
}

export async function criarNotificacao(uid, { tipo = 'geral', titulo, texto, origemId = null, chaveUnica = null, rota = null, dados = null } = {}) {
  if (!uid || !titulo) return null
  const deUid = auth.currentUser?.uid || null
  if (!deUid) return null
  const chave =
    chaveUnica && String(chaveUnica).trim() !== ''
      ? String(chaveUnica)
      : `notif_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  // AL-9: origemId limitado a 120 caracteres.
  const origemIdLimitado =
    origemId === null || origemId === undefined
      ? null
      : String(origemId).slice(0, MAX_ORIGEM_ID_CHARS)
  // AL-9: throttle por remetente/tipo/chave (1/min no cliente). A chave
  // do throttle é tipo + origem (ou a chaveUnica quando não há origem):
  // o mesmo evento não gera duas notificações no mesmo minuto.
  if (_dentroDoThrottle(deUid, tipo, origemIdLimitado || chave)) return chave
  // AL-9: `dados` limitado a 120 caracteres serializados — acima disso,
  // o payload é descartado em vez de gravar um mapa sem limite.
  let dadosLimitados = null
  if (dados && typeof dados === 'object' && !Array.isArray(dados)) {
    try {
      const serializado = JSON.stringify(dados)
      if (serializado.length <= MAX_DADOS_CHARS) dadosLimitados = dados
    } catch {
      dadosLimitados = null
    }
  }
  try {
    const ref = doc(db, 'users', uid, 'notificacoes', chave)
    // Se a notificação já existe (ex.: derivada recriada a cada
    // entrada no app), preserva o estado dela — principalmente o
    // `lida` — e não reescreve nada.
    // AL-9 (caso cross-user): com as regras novas, só o dono lê a
    // própria subcoleção — o getDoc de quem ENVIA é negado por
    // permissão e cai no catch. Nesse caso não se sabe se o doc já
    // existe, mas o `lida: false` TEM que ir no payload: a regra de
    // create exige `lida == false` e um campo ausente nega a criação
    // (antes ele era omitido aqui e TODA notificação entre usuários
    // — convite, presente, indicação — era negada em silêncio).
    // Se o doc já existir e já tiver sido lido, este setDoc com merge
    // é um update e é negado pelas regras para quem não é o dono — é
    // o dedupe por chaveUnica funcionando; o `lida` nunca é zerado
    // por aqui, porque a escrita nem acontece. Quando a leitura
    // prévia funcionou (notificação para si mesmo) e o doc existe,
    // o retorno antecipado acima já impediu qualquer reescrita.
    try {
      const existente = await getDoc(ref)
      if (existente.exists()) return chave
    } catch (errLeitura) {
      console.error('Erro ao verificar notificação existente, criando mesmo assim:', errLeitura)
    }
    const meta = metadadosTipo(tipo)
    await setDoc(
      ref,
      {
        deUid,
        tipo,
        titulo,
        texto: texto || '',
        lida: false,
        criadoEm: new Date().toISOString(),
        origemId: origemIdLimitado,
        chaveUnica: chave,
        rota: rota || meta.rota || null,
        ...(dadosLimitados ? { dados: dadosLimitados } : {}),
      },
      { merge: true }
    )
    return chave
  } catch (err) {
    console.error('Erro ao criar notificação:', err)
    return null
  }
}

// Escuta as notificações do usuário em tempo real, da mais recente
// para a mais antiga. Devolve a função de unsubscribe.
export function assinarNotificacoes(uid, callback, limite = 50) {
  if (!uid || typeof callback !== 'function') return () => {}
  const q = query(
    collection(db, 'users', uid, 'notificacoes'),
    orderBy('criadoEm', 'desc'),
    limit(limite)
  )
  return onSnapshot(
    q,
    (snapshot) => {
      callback(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })))
    },
    (err) => {
      console.error('Erro ao escutar notificações:', err)
      callback([])
    }
  )
}

export async function marcarNotificacaoComoLida(uid, notificacaoId) {
  if (!uid || !notificacaoId) return false
  try {
    await updateDoc(doc(db, 'users', uid, 'notificacoes', notificacaoId), { lida: true })
    return true
  } catch (err) {
    console.error('Erro ao marcar notificação como lida:', err)
    return false
  }
}

export async function marcarTodasComoLidas(uid, notificacoes = []) {
  if (!uid) return false
  try {
    const naoLidas = notificacoes.filter((n) => !n.lida)
    await Promise.all(
      naoLidas.map((n) => updateDoc(doc(db, 'users', uid, 'notificacoes', n.id), { lida: true }))
    )
    return true
  } catch (err) {
    console.error('Erro ao marcar todas como lidas:', err)
    return false
  }
}

export async function excluirNotificacao(uid, notificacaoId) {
  if (!uid || !notificacaoId) return false
  try {
    await deleteDoc(doc(db, 'users', uid, 'notificacoes', notificacaoId))
  } catch (err) {
    console.error('Erro ao excluir notificação:', err)
    return false
  }
  // Tombstone (bug 10/12/2026): a derivação
  // (sincronizarNotificacoesDerivadas) roda a cada entrada no app e
  // recria qualquer notificação derivada cuja condição ainda exista
  // (convite pendente, desafio terminando, conquista desbloqueada).
  // Sem registrar a dispensa, a notificação excluída voltava a
  // aparecer como não lida na próxima entrada. A chave vai para
  // `notificacoesDispensadas` no documento do usuário e a derivação
  // pula as chaves dispensadas. Se o registro falhar (ex.: regras
  // ainda não publicadas), a exclusão em si já valeu — só a proteção
  // contra a recriação fica pendente.
  try {
    await updateDoc(doc(db, 'users', uid), {
      notificacoesDispensadas: arrayUnion(
        String(notificacaoId).slice(0, MAX_ORIGEM_ID_CHARS)
      ),
    })
  } catch (errTombstone) {
    console.warn(
      'Dispensa da notificação não registrada (ela pode reaparecer):',
      errTombstone
    )
  }
  return true
}

// Conta quantas notificações da lista ainda não foram lidas.
export function contarNaoLidas(notificacoes = []) {
  return notificacoes.filter((n) => !n.lida).length
}

// ---------------------------------------------------------------------------
// Notificações derivadas (sem precisar editar outros arquivos)
// ---------------------------------------------------------------------------

// Guarda os uids já sincronizados nesta sessão do navegador, para a
// derivação não refazer as mesmas leituras a cada remontagem do sino.
const _sincronizadoNestaSessao = new Set()

function diasRestantesSemana() {
  const dias = diasDaSemana(new Date())
  const [ano, mes, dia] = dias[6].split('-').map(Number)
  const fim = new Date(ano, mes - 1, dia)
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  return Math.max(0, Math.round((fim - hoje) / 86400000))
}

// Cria as notificações que podem ser derivadas dos dados que já
// existem, sem tocar em nenhum outro arquivo:
//
//  - convite_amizade: solicitações pendentes em `solicitacoes_amizade`
//    (paraUid == uid, status == 'pendente').
//  - desafio_terminando: quando faltam 0 ou 1 dia para a semana do
//    desafio semanal acabar (uma por semana).
//  - ranking_ultrapassado: quando a posição do usuário entre os
//    amigos piorou desde a última sincronização — notifica quem está
//    imediatamente acima dele. Na primeira sincronização só grava a
//    posição atual como base, sem notificar.
//  - conquista: conquistas já desbloqueadas (gerarIdConquistas) que
//    ainda não geraram notificação. Na primeira sincronização só
//    marca a base, para não disparar de uma vez todas as conquistas
//    antigas do usuário.
//
// Roda no máximo uma vez por sessão por usuário e nunca lança erro.
export async function sincronizarNotificacoesDerivadas(uid, usuarioDados) {
  if (!uid || !usuarioDados || _sincronizadoNestaSessao.has(uid)) return
  _sincronizadoNestaSessao.add(uid)

  // Chaves dispensadas pelo usuário (lixeira): a derivação pula elas,
  // senão a notificação excluída seria recriada a cada entrada no app
  // (bug 10/12/2026) — a guarda de sessão acima só vale dentro da
  // mesma sessão; ao sair e entrar, o Set está vazio de novo.
  const dispensadas = new Set(
    Array.isArray(usuarioDados.notificacoesDispensadas)
      ? usuarioDados.notificacoesDispensadas
      : []
  )

  try {
    await sincronizarConvitesAmizade(uid, dispensadas)
  } catch (err) {
    console.error('Erro ao sincronizar convites de amizade:', err)
  }

  try {
    await sincronizarDesafioTerminando(uid, dispensadas)
  } catch (err) {
    console.error('Erro ao sincronizar fim do desafio semanal:', err)
  }

  try {
    await sincronizarUltrapassagemRanking(uid, usuarioDados, dispensadas)
  } catch (err) {
    console.error('Erro ao sincronizar ultrapassagem no ranking:', err)
  }

  try {
    await sincronizarConquistas(uid, usuarioDados, dispensadas)
  } catch (err) {
    console.error('Erro ao sincronizar conquistas:', err)
  }
}

async function sincronizarConvitesAmizade(uid, dispensadas = new Set()) {
  const q = query(
    collection(db, 'solicitacoes_amizade'),
    where('paraUid', '==', uid),
    where('status', '==', 'pendente')
  )
  const snap = await getDocs(q)
  for (const docSnap of snap.docs) {
    const solic = docSnap.data()
    let nome = 'Um atleta'
    try {
      const deSnap = await getDoc(doc(db, 'users', solic.deUid))
      if (deSnap.exists()) nome = deSnap.data().nickname || deSnap.data().nome || nome
    } catch (err) {
      console.error('Erro ao ler remetente do convite:', err)
    }
    const chaveConvite = `convite_amizade_${docSnap.id}`
    if (dispensadas.has(chaveConvite)) continue
    await criarNotificacao(uid, {
      tipo: 'convite_amizade',
      titulo: 'Novo convite de amizade',
      texto: `${nome} quer ser seu amigo no Gym Wars.`,
      origemId: docSnap.id,
      chaveUnica: chaveConvite,
    })
  }
}

async function sincronizarDesafioTerminando(uid, dispensadas = new Set()) {
  if (diasRestantesSemana() > 1) return
  const idSemana = semanaId(new Date())
  if (dispensadas.has(`desafio_fim_${idSemana}`)) return
  const diasRestantes = diasRestantesSemana()
  await criarNotificacao(uid, {
    tipo: 'desafio_terminando',
    titulo: 'O desafio semanal está terminando!',
    texto:
      diasRestantes === 0
        ? 'Hoje é o último dia da semana. Faça seu check-in e garanta seus pontos!'
        : 'Falta 1 dia para a semana terminar. Faça seu check-in e garanta seus pontos!',
    origemId: idSemana,
    chaveUnica: `desafio_fim_${idSemana}`,
  })
}

async function sincronizarUltrapassagemRanking(uid, usuarioDados, dispensadas = new Set()) {
  const amigosUids = usuarioDados.amigos || []
  if (amigosUids.length === 0) return

  const amigos = await buscarUsuariosPorListaIds(amigosUids)
  const todos = [
    { id: uid, nome: 'Você', xpTemporada: usuarioDados.xpTemporada || 0 },
    ...amigos.map((a) => ({ id: a.id, nome: nomeExibicao(a), xpTemporada: a.xpTemporada || 0 })),
  ].sort((a, b) => (b.xpTemporada || 0) - (a.xpTemporada || 0))

  const minhaPosicao = todos.findIndex((p) => p.id === uid) + 1
  const posicaoAnterior = usuarioDados.ultimaPosicaoRanking

  // Primeira sincronização: só grava a base, sem notificar ninguém
  // que já estava à frente há tempos.
  if (posicaoAnterior === undefined || posicaoAnterior === null) {
    await updateDoc(doc(db, 'users', uid), { ultimaPosicaoRanking: minhaPosicao }).catch(() => {})
    return
  }

  if (minhaPosicao > posicaoAnterior) {
    const acima = todos[minhaPosicao - 2]
    if (acima && acima.id !== uid) {
      const chaveRanking = `ranking_ultrapassado_${acima.id}_${currentMonthKey()}`
      if (!dispensadas.has(chaveRanking)) {
        await criarNotificacao(uid, {
          tipo: 'ranking_ultrapassado',
          titulo: `${acima.nome} passou você no ranking!`,
          texto: `${acima.nome} está com ${acima.xpTemporada || 0} XP na temporada, à sua frente. Treine e recupere sua posição!`,
          origemId: acima.id,
          chaveUnica: chaveRanking,
        })
      }
    }
  }

  if (minhaPosicao !== posicaoAnterior) {
    await updateDoc(doc(db, 'users', uid), { ultimaPosicaoRanking: minhaPosicao }).catch(() => {})
  }
}

async function sincronizarConquistas(uid, usuarioDados, dispensadas = new Set()) {
  const desbloqueadas = gerarIdConquistas({
    streak: usuarioDados.streak || 0,
    checkinsTotal: usuarioDados.checkinsTotal || 0,
    xp: usuarioDados.xp || 0,
    historicoFotos: usuarioDados.historicoFotos || [],
    amigos: usuarioDados.amigos || [],
    // 'Dia Perfeito' depende das metas de hoje, que este sync não
    // calcula — a notificação dela vem do ponto de integração na
    // ConquistasScreen (ver fim do arquivo).
    metasConcluidasHoje: [],
  })
  if (desbloqueadas.length === 0) return

  // Primeira sincronização: marca a base sem notificar as conquistas
  // antigas, para o usuário não receber tudo de uma vez.
  if (!usuarioDados.notificacoesConquistasSincronizadas) {
    await updateDoc(doc(db, 'users', uid), { notificacoesConquistasSincronizadas: true }).catch(() => {})
    return
  }

  for (const id of desbloqueadas) {
    const conquista = CONQUISTAS.find((c) => c.id === id)
    if (!conquista) continue
    if (dispensadas.has(`conquista_${id}`)) continue
    await criarNotificacao(uid, {
      tipo: 'conquista',
      titulo: `Conquista desbloqueada: ${conquista.nome}!`,
      texto: conquista.descricao,
      origemId: id,
      chaveUnica: `conquista_${id}`,
    })
  }
}

// ---------------------------------------------------------------------------
// Atalhos tipados (para os pontos de integração dispararem no evento)
// ---------------------------------------------------------------------------

export function notificarConviteAmizade(uidDestino, nomeRemetente, solicitacaoId) {
  return criarNotificacao(uidDestino, {
    tipo: 'convite_amizade',
    titulo: 'Novo convite de amizade',
    texto: `${nomeRemetente} quer ser seu amigo no Gym Wars.`,
    origemId: solicitacaoId || null,
    chaveUnica: solicitacaoId ? `convite_amizade_${solicitacaoId}` : null,
  })
}

export function notificarConviteGrupo(uidDestino, nomeGrupo, grupoId, nomeConvidante, sufixoChave = null) {
  return criarNotificacao(uidDestino, {
    tipo: 'convite_grupo',
    titulo: `Convite para o clã ${nomeGrupo}`,
    texto: nomeConvidante
      ? `${nomeConvidante} convidou você para o clã ${nomeGrupo}.`
      : `Você foi convidado para o clã ${nomeGrupo}.`,
    origemId: grupoId || null,
    // sufixoChave: re-convite após recusa precisa de chave nova, senão
    // o dedupe por chaveUnica engole o aviso (o doc antigo já existe).
    chaveUnica: grupoId
      ? `convite_grupo_${grupoId}_${uidDestino}${sufixoChave ? `_${sufixoChave}` : ''}`
      : null,
  })
}

export function notificarConquista(uid, conquistaId) {
  const conquista = CONQUISTAS.find((c) => c.id === conquistaId)
  if (!conquista) return Promise.resolve(null)
  return criarNotificacao(uid, {
    tipo: 'conquista',
    titulo: `Conquista desbloqueada: ${conquista.nome}!`,
    texto: conquista.descricao,
    origemId: conquistaId,
    chaveUnica: `conquista_${conquistaId}`,
  })
}

export function notificarUltrapassagemRanking(uid, nomeAmigo, amigoUid, xpAmigo) {
  return criarNotificacao(uid, {
    tipo: 'ranking_ultrapassado',
    titulo: `${nomeAmigo} passou você no ranking!`,
    texto: `${nomeAmigo} está com ${xpAmigo || 0} XP na temporada, à sua frente. Treine e recupere sua posição!`,
    origemId: amigoUid || null,
    chaveUnica: amigoUid ? `ranking_ultrapassado_${amigoUid}_${currentMonthKey()}` : null,
  })
}

// Duelo 1x1: convite, resposta ou resultado. O chamador monta título e
// texto; `origemId` é o id do duelo e `chaveUnica` evita duplicar a
// mesma notificação (ex.: convite + resposta + resultado do mesmo duelo
// usam chaves diferentes).
export function notificarDuelo(uidDestino, { titulo, texto, origemId = null, chaveUnica = null } = {}) {
  return criarNotificacao(uidDestino, {
    tipo: 'duelo',
    titulo,
    texto,
    origemId,
    chaveUnica,
  })
}

// ---------------------------------------------------------------------------
// Pontos de integração (NÃO implementados aqui — exigem editar os arquivos
// indicados; o coordenador decide quando ligar cada um):
//
// 1. Convite de amizade no momento do envio
//    Arquivo: src/screens/AmigosScreen.jsx
//    Função: handleEnviarSolicitacaoPorAlvo(alvoId)
//    Depois do addDoc em `solicitacoes_amizade`, chamar:
//      notificarConviteAmizade(alvoId, nomeExibicao(usuarioDados), <id do doc criado>)
//    (Hoje a notificação já chega por derivação ao abrir o app, com um
//    pequeno atraso; este ponto a tornaria instantânea.)
//
// 2. Convite para grupo / entrada em clã — FEITO (convite com aceite):
//    o líder convida em src/utils/convitesCla.js (convidarParaCla), que
//    chama notificarConviteGrupo() no momento do convite; o convidado
//    aceita/recusa na tela Clãs (seção "Convites para clãs").
//
// 3. Conquista desbloqueada (inclui 'Dia Perfeito')
//    Arquivo: src/screens/ConquistasScreen.jsx
//    Função: useEffect que persiste as conquistas novas (o que chama
//    updateDoc com { conquistas: atualizadas })
//    Dentro do novas.forEach, junto ao showToast, chamar:
//      notificarConquista(user.uid, id)
//    (A derivação já cobre as outras 7 conquistas; só 'Dia Perfeito'
//    depende deste ponto, porque o sync não calcula as metas de hoje.)
//
// 4. Amigo passou o usuário no ranking (disparo imediato)
//    Arquivo: src/screens/RankingScreen.jsx
//    Depois de montar o ranking ordenado por xpTemporada, comparar a
//    posição do usuário com a salva em users/{uid}.ultimaPosicaoRanking
//    e, se piorou, chamar notificarUltrapassagemRanking(uid, nome,
//    amigoUid, xpAmigo). Hoje a mesma detecção já acontece por
//    derivação quando o sino monta (sincronizarNotificacoesDerivadas).
//
// 5. Desafio semanal terminando (disparo imediato)
//    Não há um ponto de disparo por evento: a derivação em
//    sincronizarDesafioTerminando já cria a notificação quando faltam
//    0 ou 1 dia para o fim da semana, sempre que o app abre.
//
// Regras do Firestore (ver firestore.rules na raiz do repositório):
//   match /users/{uid}/notificacoes/{notificacaoId} {
//     allow read, delete: if isOwner(uid);
//     allow update: só o campo `lida`;
//     allow create: qualquer autenticado, com o id do documento igual à
//       chaveUnica e deUid igual ao uid de quem cria.
// ---------------------------------------------------------------------------
