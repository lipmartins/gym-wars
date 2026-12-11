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
// (no primeiro check-in) e 100 moedas para quem indicou (por indicado
// que fez o primeiro check-in).
//
// Fluxo:
//   1. O indicador compartilha `${origin}/?ref=<nickname>`.
//   2. O App guarda o `ref` em localStorage ('gymwars_ref') ao carregar
//      — sobrevive ao cadastro e à verificação de e-mail.
//   3. Na CRIAÇÃO do perfil (nunca no login), o ref é resolvido
//      nickname→uid e gravado como `indicadoPor` no documento novo.
//   4. No primeiro check-in do indicado, o indicador recebe uma
//      notificação (tipo 'geral', dados.tipo == 'indicacao', dedupe pela
//      chaveUnica `indicacao_<uid>`).
//   5. Os dois resgates são EXPLÍCITOS, na tela de convite, e passam
//      pelos carve-outs de moedasValido() nas regras (delta de XP == 0,
//      +100 moedas, com dedupe: bonusConviteRecebido só vira true uma
//      vez; resgates_convite/{uid}_{indicadoUid} só é criado uma vez).

export const CHAVE_REF_CONVITE = 'gymwars_ref'
export const RECOMPENSA_CONVITE_MOEDAS = 100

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

// Bônus do INDICADO: 100 moedas no primeiro check-in.
// Guardas lidas no próprio documento (indicadoPor setado,
// bonusConviteRecebido ainda false, checkinsTotal >= 1). O updateDoc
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
    if ((dados.checkinsTotal || 0) < 1) {
      return { sucesso: false, erro: 'Faça seu primeiro check-in para liberar o bônus.' }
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

// Recompensa do INDICADOR: 100 moedas por indicado que fez o primeiro
// check-in. Dedupe em dois passos: (1) cria o doc de resgate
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

// Disparo da notificação ao indicador quando o indicado faz o PRIMEIRO
// check-in. Tipo 'geral' (sem verificação de evento nas regras) com
// dados.tipo == 'indicacao' — é assim que a tela de convite lista as
// recompensas pendentes. A chaveUnica `indicacao_<uid>` faz o dedupe:
// uma segunda tentativa vira update negado pelas regras. Nunca lança.
export async function notificarIndicadorPrimeiroCheckin({ uid, nickname, indicadoPor }) {
  if (!uid || !indicadoPor) return null
  try {
    return await criarNotificacao(indicadoPor, {
      tipo: 'geral',
      titulo: 'Seu indicado treinou!',
      texto: `@${nickname || 'um atleta'} fez o primeiro check-in. Resgate 100 moedas.`,
      chaveUnica: `indicacao_${uid}`,
      rota: 'convite',
      dados: { tipo: 'indicacao', indicadoUid: uid, indicadoNickname: nickname || '' },
    })
  } catch (err) {
    console.error('Erro ao notificar indicador:', err)
    return null
  }
}
