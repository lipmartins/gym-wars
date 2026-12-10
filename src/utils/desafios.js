import { db, auth } from '../firebase'
import { doc, setDoc, getDoc, increment } from 'firebase/firestore'

// Desafios semanais (segunda a domingo).
// Os totais da semana ficam num documento por semana na coleção
// `desafios_semanais`, com doc id = data da segunda-feira (YYYY-MM-DD):
// { semanaInicio: 'YYYY-MM-DD', participantes: { [uid]: { checkins, xp } } }
// Cada ação (check-in ou meta concluída) incrementa os totais desse
// documento. O XP exato de metas passadas não é derivável do
// historicoDias, por isso os totais são acumulados no momento da ação.

/**
 * Formata uma data como YYYY-MM-DD (horário local).
 * @param {Date} data
 * @returns {string}
 */
function formatarISO(data) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
}

/**
 * Retorna a Date da segunda-feira da semana da data informada.
 * @param {Date} [data=new Date()]
 * @returns {Date}
 */
export function segundaDaSemana(data = new Date()) {
  const d = new Date(data)
  d.setHours(0, 0, 0, 0)
  const diaSemana = d.getDay() // 0 = domingo, 1 = segunda, ...
  const diff = diaSemana === 0 ? -6 : 1 - diaSemana
  d.setDate(d.getDate() + diff)
  return d
}

/**
 * Retorna o id da semana ('YYYY-MM-DD' da segunda-feira) da data informada.
 * @param {Date} [data=new Date()]
 * @returns {string}
 */
export function semanaId(data = new Date()) {
  return formatarISO(segundaDaSemana(data))
}

/**
 * Retorna as 7 datas ISO (segunda a domingo) da semana da data informada.
 * @param {Date} [data=new Date()]
 * @returns {Array<string>}
 */
export function diasDaSemana(data = new Date()) {
  const segunda = segundaDaSemana(data)
  return Array.from({ length: 7 }, (_, i) => {
    const dia = new Date(segunda)
    dia.setDate(segunda.getDate() + i)
    return formatarISO(dia)
  })
}

/**
 * Retorna o id da semana anterior ('YYYY-MM-DD' da segunda-feira passada).
 * @param {Date} [data=new Date()]
 * @returns {string}
 */
export function semanaAnteriorId(data = new Date()) {
  const segunda = segundaDaSemana(data)
  segunda.setDate(segunda.getDate() - 7)
  return formatarISO(segunda)
}

/**
 * Registra uma ação do usuário nos totais da semana atual (fire-and-forget:
 * nunca lança erro para quem chama).
 *
 * AL-6 (scan 10/12/2026): antes, qualquer chamada com qualquer uid e
 * qualquer valor era aceita, inclusive para semanas passadas/futuras.
 * Agora: (a) só o próprio usuário logado pode registrar ações para si
 * (`uid === auth.currentUser.uid`); (b) os incrementos são validados e
 * limitados ao que uma ação honesta gera (no máximo 1 check-in e 50 XP
 * por chamada — o maior ganho honesto de uma única ação é o check-in);
 * (c) há um teto por dia no cliente (no máximo 200 XP/dia — check-in 50
 * + metas 95 + bônus dia perfeito 15 + missão 10 + bônus de duelo 30 —
 * e 1 check-in/dia); (d) a escrita vai SEMPRE para a semana corrente,
 * exceto quando o chamador passa `semanaId` explícita — usada SÓ pelo
 * encerramento de duelo (AL-5), que credita o bônus na semana do duelo;
 * a semana explícita precisa ser uma segunda-feira válida, nunca futura.
 * Tudo isso é defesa no cliente: a trava definitiva precisa estar nas
 * regras do Firestore / numa Cloud Function — por escrita direta no
 * console o placar continua burlável (ver relatório do scan).
 * @param {string} uid
 * @param {{ checkins?: number, xp?: number }} [totais]
 * @param {{ semanaId?: string }} [opts] - semana explícita (só duelo)
 * @returns {Promise<void>}
 */
// Maior ganho honesto de UMA ação: check-in (+50 XP). Metas dão no
// máximo 20 XP por chamada, o bônus de duelo 30 XP.
export const MAX_XP_POR_ACAO = 50
export const MAX_CHECKINS_POR_ACAO = 1
// Maior total honesto de UM dia: check-in 50 + 9 metas diárias 95 +
// bônus "Dia perfeito" 15 + missão surpresa 10 + bônus de duelo 30.
export const MAX_XP_POR_DIA = 200
export const MAX_CHECKINS_POR_DIA = 1

// Totais já registrados nesta sessão, por uid+dia — base do teto diário
// no cliente. É best-effort (zera ao recarregar a página); a trava
// definitiva é do servidor/regras.
const _totaisDoDia = new Map()

function _chaveDia(uid) {
  const hoje = new Date()
  const dia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`
  return `${uid}:${dia}`
}

function _ehSegundaValida(idSemana) {
  if (typeof idSemana !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(idSemana)) return false
  const [ano, mes, dia] = idSemana.split('-').map(Number)
  const data = new Date(ano, mes - 1, dia)
  if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia) return false
  // Precisa ser segunda-feira e não pode ser semana futura.
  return data.getDay() === 1 && idSemana <= semanaId(new Date())
}

export async function registrarAcaoSemanal(uid, { checkins = 0, xp = 0 } = {}, { semanaId: semanaExplicita } = {}) {
  if (!uid) return
  // (a) só o próprio usuário logado registra ações para si.
  if (auth.currentUser?.uid !== uid) {
    console.error('registrarAcaoSemanal recusado: uid diferente do usuário logado.')
    return
  }
  // (b) valida e limita os incrementos de UMA chamada.
  const checkinsValidos = Number.isFinite(Number(checkins)) ? Math.floor(Number(checkins)) : 0
  const xpValido = Number.isFinite(Number(xp)) ? Math.floor(Number(xp)) : 0
  if (checkinsValidos < 0 || xpValido < 0) return
  if (checkinsValidos > MAX_CHECKINS_POR_ACAO || xpValido > MAX_XP_POR_ACAO) {
    console.error('registrarAcaoSemanal recusado: incremento acima do máximo honesto por ação.', { checkins, xp })
    return
  }
  if (checkinsValidos === 0 && xpValido === 0) return
  // (c) teto por dia no cliente (best-effort, por sessão).
  const chaveDia = _chaveDia(uid)
  const acumulado = _totaisDoDia.get(chaveDia) || { checkins: 0, xp: 0 }
  if (
    acumulado.checkins + checkinsValidos > MAX_CHECKINS_POR_DIA ||
    acumulado.xp + xpValido > MAX_XP_POR_DIA
  ) {
    console.error('registrarAcaoSemanal recusado: teto diário atingido.', { checkins, xp })
    return
  }
  // (d) semana: sempre a corrente, salvo semana explícita válida (duelo).
  let id = semanaId(new Date())
  if (semanaExplicita !== undefined && semanaExplicita !== null) {
    if (!_ehSegundaValida(semanaExplicita)) {
      console.error('registrarAcaoSemanal recusado: semana explícita inválida.', semanaExplicita)
      return
    }
    id = semanaExplicita
  }
  try {
    await setDoc(
      doc(db, 'desafios_semanais', id),
      {
        semanaInicio: id,
        [`participantes.${uid}.checkins`]: increment(checkinsValidos),
        [`participantes.${uid}.xp`]: increment(xpValido),
      },
      { merge: true }
    )
    // Só soma no acumulado do dia depois da escrita bem-sucedida.
    _totaisDoDia.set(chaveDia, {
      checkins: acumulado.checkins + checkinsValidos,
      xp: acumulado.xp + xpValido,
    })
  } catch (err) {
    console.error('Erro ao registrar ação no desafio semanal:', err)
  }
}

/**
 * Lê o documento do desafio de uma semana.
 * @param {string} idSemana - 'YYYY-MM-DD' da segunda-feira da semana
 * @returns {Promise<{ semanaInicio: string, participantes: Record<string, { checkins: number, xp: number }> } | null>}
 */
export async function lerDesafioSemana(idSemana) {
  if (!idSemana) return null
  try {
    const snap = await getDoc(doc(db, 'desafios_semanais', idSemana))
    if (!snap.exists()) return null
    const dados = snap.data()
    return {
      semanaInicio: dados.semanaInicio || idSemana,
      participantes: dados.participantes || {},
    }
  } catch (err) {
    console.error('Erro ao ler desafio semanal:', err)
    return null
  }
}
