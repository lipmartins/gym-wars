import { db } from '../firebase'
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { criarNotificacao } from './notificacoes'

// Convite com recompensa (Função 4): 100 moedas para quem foi indicado
// (ao completar 3 check-ins em dias diferentes) e 100 moedas para quem
// indicou (por indicado que completou 3 check-ins em dias diferentes,
// no máximo 10 indicações premiadas por conta).
//
// O gatilho de 3 dias é antifraude: com recompensa no 1º check-in,
// bastava criar contas falsas com o próprio link, fazer um check-in
// com qualquer foto e colher 100 moedas em cada conta — e a conta falsa
// ainda podia presentear o item comprado com essas moedas para a conta
// principal. Com 3 dias, farmar passa a custar dias por conta, e o
// teto de 10 limita o estrago total. A autoindicação continua
// bloqueada na criação do perfil e nas regras.
//
// Fluxo:
//   1. O indicador compartilha `${origin}/?ref=<nickname>`.
//   2. O App guarda o `ref` em localStorage ('gymwars_ref') ao carregar
//      — sobrevive ao cadastro e à verificação de e-mail.
//   3. Na CRIAÇÃO do perfil (nunca no login), o ref é resolvido
//      nickname→uid e gravado como `indicadoPor` no documento novo.
//   4. No TERCEIRO check-in do indicado (3º dia diferente), o indicador
//      recebe uma notificação (tipo 'geral', dados.tipo == 'indicacao',
//      dedupe pela chaveUnica `indicacao_<uid>`).
//   5. Os dois resgates são EXPLÍCITOS, na tela de convite, e passam
//      pelos carve-outs de moedasValido() nas regras (delta de XP == 0,
//      +100 moedas, indicado com checkinsTotal >= 3, indicador com menos
//      de 10 resgates; dedupe: bonusConviteRecebido só vira true uma
//      vez; resgates_convite/{uid}_{indicadoUid} só é criado uma vez).

export const CHAVE_REF_CONVITE = 'gymwars_ref'
export const RECOMPENSA_CONVITE_MOEDAS = 100
// Antifraude (Função 4): nº de check-ins em dias diferentes que o
// indicado precisa completar para liberar as duas recompensas, e o
// teto de indicações premiadas por conta (10 × 100 = 1.000 moedas).
export const CHECKINS_PARA_RECOMPENSA_CONVITE = 3
export const LIMITE_INDICACOES_PREMIADAS = 10

const NICK_VALIDO = /^[a-z0-9_]{3,20}$/

export function linkConvite(nickname) {
  return `${window.location.origin}/?ref=${nickname || ''}`
}

// Lê `?ref=` da URL e guarda em localStorage. Só guarda nickname com
// formato válido; nunca sobrescreve um ref já guardado por um link mais
// recente? — sobrescreve: o último link aberto é o que vale.
export function guardarRefConviteDaUrl() {
  try {
    const params = new URLSearchParams(window.location.search)
    const ref = (params.get('ref') || '').trim().toLowerCase()
    if (!ref || !NICK_VALIDO.test(ref)) return null
    window.localStorage.setItem(CHAVE_REF_CONVITE, ref)
    return ref
  } catch {
    return null
  }
}

export function lerRefConvite() {
  try {
    const ref = (window.localStorage.getItem(CHAVE_REF_CONVITE) || '').trim().toLowerCase()
    return NICK_VALIDO.test(ref) ? ref : null
  } catch {
    return null
  }
}

export function limparRefConvite() {
  try {
    window.localStorage.removeItem(CHAVE_REF_CONVITE)
  } catch {
    // Sem localStorage, não há o que limpar.
  }
}

// Resolve nickname→uid com o mesmo padrão da busca de AmigosScreen:
// orderBy('nickname') ASC + limit 25 — cabe em listaConsultaApp().
// Devolve o uid ou null (nickname inexistente ou sem acesso).
export async function resolverUidPorNickname(nickname) {
  const nick = (nickname || '').replace(/@/g, '').trim().toLowerCase()
  if (!NICK_VALIDO.test(nick)) return null
  try {
    const q = query(
      collection(db, 'users'),
      where('nickname', '==', nick),
      orderBy('nickname'),
      limit(25)
    )
    const snap = await getDocs(q)
    if (snap.empty) return null
    return snap.docs[0].id
  } catch (err) {
    console.error('Erro ao resolver nickname:', err)
    return null
  }
}

// Bônus do INDICADO: 100 moedas ao completar 3 check-ins em dias
// diferentes. Guardas lidas no próprio documento (indicadoPor setado,
// bonusConviteRecebido ainda false, checkinsTotal >= 3). O updateDoc
// passa no carve-out (a) de moedasValido(): +100 moedas, XP parado,
// bonusConviteRecebido false→true, indicadoPor é string.
export async function resgatarBonusIndicado(uid) {
  if (!uid) return { sucesso: false, erro: 'Usuário não autenticado.' }
  try {
    const snap = await getDoc(doc(db, 'users', uid))
    if (!snap.exists()) return { sucesso: false, erro: 'Perfil não encontrado.' }
    const dados = snap.data() || {}
    if (!dados.indicadoPor || typeof dados.indicadoPor !== 'string') {
      return { sucesso: false, erro: 'Você entrou sem link de convite.' }
    }
    if (dados.bonusConviteRecebido === true) {
      return { sucesso: false, jaResgatado: true, erro: 'Você já resgatou esse bônus.' }
    }
    if ((dados.checkinsTotal || 0) < CHECKINS_PARA_RECOMPENSA_CONVITE) {
      return { sucesso: false, erro: 'Faça check-in em 3 dias diferentes para liberar o bônus.' }
    }
    await updateDoc(doc(db, 'users', uid), {
      moedas: increment(RECOMPENSA_CONVITE_MOEDAS),
      bonusConviteRecebido: true,
    })
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao resgatar bônus de indicado:', err)
    return { sucesso: false, erro: 'Não foi possível resgatar agora. Tente novamente.' }
  }
}

// Recompensa do INDICADOR: 100 moedas por indicado que completou 3
// check-ins em dias diferentes, no máximo 10 indicações premiadas por
// conta. Dedupe em dois passos: (1) cria o doc de resgate
// `resgates_convite/{uid}_{indicadoUid}` — se já existir, a escrita é
// negada pelas regras (sem update) e o resgate é tratado como já feito;
// (2) credita as moedas e marca o indicado como resgatado no próprio
// documento (passa no carve-out (b) de moedasValido()).
export async function resgatarRecompensaConvite(uid, indicadoUid) {
  if (!uid || !indicadoUid) return { sucesso: false, erro: 'Dados inválidos.' }
  if (uid === indicadoUid) return { sucesso: false, erro: 'Você não pode resgatar a própria indicação.' }
  const resgateId = `${uid}_${indicadoUid}`
  try {
    const existente = await getDoc(doc(db, 'resgates_convite', resgateId))
    if (existente.exists()) {
      return { sucesso: false, jaResgatado: true, erro: 'Você já resgatou essa recompensa.' }
    }
  } catch (err) {
    console.error('Erro ao verificar resgate de convite:', err)
    return { sucesso: false, erro: 'Não foi possível resgatar agora. Tente novamente.' }
  }
  // Antifraude (mensagem amigável — as regras impõem o mesmo): o
  // indicado precisa ter 3 check-ins e a conta ainda não pode ter
  // atingido o teto de 10 indicações premiadas.
  try {
    const [snapIndicado, snapProprio] = await Promise.all([
      getDoc(doc(db, 'users', indicadoUid)),
      getDoc(doc(db, 'users', uid)),
    ])
    if (!snapIndicado.exists() || (snapIndicado.data()?.checkinsTotal || 0) < CHECKINS_PARA_RECOMPENSA_CONVITE) {
      return { sucesso: false, erro: 'O indicado ainda não completou 3 dias de treino.' }
    }
    const jaResgatadas = snapProprio.exists() && Array.isArray(snapProprio.data()?.convitesResgatados)
      ? snapProprio.data().convitesResgatados.length
      : 0
    if (jaResgatadas >= LIMITE_INDICACOES_PREMIADAS) {
      return { sucesso: false, erro: 'Você já atingiu o limite de 10 indicações premiadas.' }
    }
  } catch (err) {
    console.error('Erro ao verificar elegibilidade do resgate:', err)
    return { sucesso: false, erro: 'Não foi possível verificar agora. Tente novamente.' }
  }
  try {
    await setDoc(doc(db, 'resgates_convite', resgateId), {
      refUid: uid,
      indicadoUid,
      criadoEm: new Date().toISOString(),
    })
  } catch (err) {
    // Doc criado entre a leitura e a escrita (ou já existia): as regras
    // negam o setDoc sobre doc existente — é o dedupe funcionando.
    console.error('Erro ao criar resgate de convite:', err)
    return { sucesso: false, jaResgatado: true, erro: 'Você já resgatou essa recompensa.' }
  }
  try {
    await updateDoc(doc(db, 'users', uid), {
      moedas: increment(RECOMPENSA_CONVITE_MOEDAS),
      convitesResgatados: arrayUnion(indicadoUid),
      ultimoConviteResgatado: indicadoUid,
    })
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao creditar recompensa de convite:', err)
    // O doc de resgate já existe, então uma nova tentativa vai cair no
    // "já resgatado" acima — sem Cloud Function não há como amarrar as
    // duas escritas numa transação entre coleções (as regras não
    // permitem transação entre docs de coleções diferentes com essa
    // validação). Reportado como limitação no relatório final.
    return { sucesso: false, erro: 'O resgate foi registrado, mas as moedas não foram creditadas. Fale com o suporte.' }
  }
}

// Disparo da notificação ao indicador quando o indicado completa o
// TERCEIRO check-in (3º dia diferente — é quando a recompensa libera).
// Tipo 'geral' (sem verificação de evento nas regras) com dados.tipo
// == 'indicacao' — é assim que a tela de convite lista as recompensas
// pendentes. A chaveUnica `indicacao_<uid>` faz o dedupe: uma segunda
// tentativa vira update negado pelas regras. Nunca lança.
export async function notificarIndicadorCheckinsCompletos({ uid, nickname, indicadoPor }) {
  if (!uid || !indicadoPor) return null
  try {
    return await criarNotificacao(indicadoPor, {
      tipo: 'geral',
      titulo: 'Seu indicado completou 3 dias de treino!',
      texto: `@${nickname || 'um atleta'} completou 3 dias de treino. Resgate 100 moedas.`,
      chaveUnica: `indicacao_${uid}`,
      rota: 'convite',
      dados: { tipo: 'indicacao', indicadoUid: uid, indicadoNickname: nickname || '' },
    })
  } catch (err) {
    console.error('Erro ao notificar indicador:', err)
    return null
  }
}
