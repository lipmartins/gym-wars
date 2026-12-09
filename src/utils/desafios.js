import { db } from '../firebase'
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
 * @param {string} uid
 * @param {{ checkins?: number, xp?: number }} [totais]
 * @returns {Promise<void>}
 */
export async function registrarAcaoSemanal(uid, { checkins = 0, xp = 0 } = {}) {
  if (!uid) return
  try {
    const id = semanaId(new Date())
    await setDoc(
      doc(db, 'desafios_semanais', id),
      {
        semanaInicio: id,
        [`participantes.${uid}.checkins`]: increment(checkins),
        [`participantes.${uid}.xp`]: increment(xp),
      },
      { merge: true }
    )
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
