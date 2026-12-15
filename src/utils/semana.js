// Helpers puros de semana (segunda a domingo), sem Firestore.
//
// Ficam separados de utils/desafios.js de propósito: telas e
// componentes da abertura do app (ModalDuelo, central de
// notificações) só precisam do id da semana para montar consultas —
// importar daqui evita puxar o módulo inteiro de desafios (escrita
// dos totais semanais) para o bundle inicial. desafios.js reexporta
// estas funções, então quem já importava de lá continua funcionando.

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
