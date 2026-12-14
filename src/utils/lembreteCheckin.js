// Lembrete inteligente de check-in — lógica pura do padrão de horário.
//
// O check-in grava a HORA (minutos desde a meia-noite, fuso
// America/Sao_Paulo) no documento privado do usuário
// (`historicoHorasCheckin`: [{ data: 'AAAA-MM-DD', minutos }], últimos
// 30 registros — ver src/utils/xp.js). A partir de 5 check-ins com
// hora, calculamos:
//   - horário típico: mediana dos minutos (mediana, não média, para um
//     treino fora do padrão não deslocar o lembrete);
//   - dias típicos da semana: dias com 2+ check-ins no histórico; se
//     nenhum dia se repete (ex.: 5 dias seguidos, cada um uma vez), os
//     dias presentes contam como típicos — quem treina quase todo dia
//     não fica sem lembrete.
// Sem 5 registros, NÃO há padrão e NÃO há lembrete (nada de inventar
// horário). O disparador (api/lembretes-checkin.js) importa este mesmo
// arquivo — lógica única no cliente e no servidor, sem dependências.
//
// Janela do lembrete: de 60 a 30 minutos ANTES do horário típico. O
// agendamento externo deve chamar o endpoint a cada 15 minutos para
// não pular a janela.

export const MIN_CHECKINS_PADRAO = 5
export const MAX_HISTORICO_HORAS = 30
export const JANELA_ANTES_MIN = 60
export const JANELA_ATE_MIN = 30

const FUSO = 'America/Sao_Paulo'

// Data (AAAA-MM-DD) e minutos do dia em São Paulo para um instante.
// O servidor da Vercel roda em UTC e o celular pode estar em outro
// fuso — o padrão do app é sempre o horário de São Paulo.
export function agoraSaoPaulo(quando = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(quando)
  const valor = (tipo) => partes.find((p) => p.type === tipo)?.value || '0'
  const data = `${valor('year')}-${valor('month')}-${valor('day')}`
  const minutos = Number(valor('hour')) * 60 + Number(valor('minute'))
  return { data, minutos }
}

// Dia da semana (0=domingo … 6=sábado) de uma data AAAA-MM-DD.
// Date.UTC evita o fuso do aparelho deslocar o dia.
export function diaSemanaDeData(dataISO) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dataISO || ''))
  if (!m) return null
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()
}

// Data AAAA-MM-DD do dia anterior (para saber se o streak está vivo).
export function diaAnterior(dataISO) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dataISO || ''))
  if (!m) return null
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1))
  return d.toISOString().slice(0, 10)
}

function registroValido(r) {
  return (
    r &&
    typeof r === 'object' &&
    diaSemanaDeData(r.data) !== null &&
    Number.isInteger(r.minutos) &&
    r.minutos >= 0 &&
    r.minutos < 24 * 60
  )
}

// Acrescenta o registro de hoje ao histórico (um por dia, últimos 30).
// Usado dentro da transação do check-in.
export function historicoComCheckin(historico, dataISO, minutos) {
  const lista = (Array.isArray(historico) ? historico : []).filter(
    (r) => registroValido(r) && r.data !== dataISO
  )
  lista.push({ data: dataISO, minutos })
  lista.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0))
  return lista.slice(-MAX_HISTORICO_HORAS)
}

// Padrão do usuário ou null (dados insuficientes = sem lembrete).
export function calcularPadraoCheckin(historico) {
  const lista = (Array.isArray(historico) ? historico : []).filter(registroValido)
  if (lista.length < MIN_CHECKINS_PADRAO) return null

  const minutosOrdenados = lista.map((r) => r.minutos).sort((a, b) => a - b)
  const meio = Math.floor(minutosOrdenados.length / 2)
  const minutosTipico =
    minutosOrdenados.length % 2 === 1
      ? minutosOrdenados[meio]
      : Math.round((minutosOrdenados[meio - 1] + minutosOrdenados[meio]) / 2)

  const contagemPorDia = new Map()
  for (const r of lista) {
    const dia = diaSemanaDeData(r.data)
    contagemPorDia.set(dia, (contagemPorDia.get(dia) || 0) + 1)
  }
  let diasTipicos = [...contagemPorDia.entries()]
    .filter(([, qtd]) => qtd >= 2)
    .map(([dia]) => dia)
  if (diasTipicos.length === 0) diasTipicos = [...contagemPorDia.keys()]

  return { minutosTipico, diasTipicos, totalCheckins: lista.length }
}

// Agora está na janela de lembrete (60–30 min antes do horário típico)?
export function dentroDaJanelaLembrete(padrao, minutosAgora) {
  if (!padrao) return false
  const faltam = padrao.minutosTipico - minutosAgora
  return faltam >= JANELA_ATE_MIN && faltam <= JANELA_ANTES_MIN
}

// Texto do lembrete (pedido do dono, 14 dez 2026). O número só entra
// se o streak estiver vivo (check-in ontem); senão, variante sem número.
export function mensagemLembreteCheckin(streak, streakVivo) {
  const titulo = 'Gym Wars'
  const corpo =
    streakVivo && Number.isInteger(streak) && streak > 0
      ? `Bora manter o streak de ${streak} ${streak === 1 ? 'dia' : 'dias'}? Entre e faça o seu check-in 💪`
      : 'Bora treinar hoje? Entre e faça o seu check-in 💪'
  return { titulo, corpo }
}
