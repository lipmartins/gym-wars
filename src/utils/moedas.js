// Compra de moedas via Mercado Pago (Checkout Pro) + promoção mensal.
//
// O preço e as moedas de cada pacote são validados NO SERVIDOR (api/_lib.js):
// aqui o catálogo serve só para exibição — o cliente envia apenas o pacoteId
// e o servidor cria o pagamento. O crédito das moedas é feito pelo webhook
// do servidor, nunca pelo app.
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase'

// Mesmo catálogo do servidor (api/_lib.js) — só para exibição.
// Manter sincronizado: o preço real é o do servidor.
export const PACOTES_MOEDAS_CLIENTE = [
  { id: 'pacote-500', moedas: 500, preco: 4.9 },
  { id: 'pacote-1200', moedas: 1200, preco: 9.9 },
  { id: 'pacote-5000', moedas: 5000, preco: 29.9 },
]

export const SEM_PROMO = { promoAtiva: false, promoBonusPercentual: 0, promoDiasDoMes: [] }

// Dia do mês em São Paulo (a promoção é mensal, no fuso do Brasil).
export function diaDoMesSaoPaulo() {
  return Number(
    new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric' }).format(new Date())
  )
}

// A promoção vale nos dias do mês listados em promoDiasDoMes (ex.: [1..7]).
export function promoVigenteCliente(config) {
  if (!config?.promoAtiva) return false
  const dias = Array.isArray(config.promoDiasDoMes) ? config.promoDiasDoMes : []
  return dias.length > 0 && dias.includes(diaDoMesSaoPaulo())
}

// Moedas entregues por um pacote, já com o bônus da promoção (se vigente).
// O PREÇO nunca muda com a promoção — só a quantidade de moedas.
export function moedasComBonus(pacote, config) {
  const bonus = promoVigenteCliente(config) ? Number(config.promoBonusPercentual || 0) : 0
  return Math.floor(pacote.moedas * (1 + bonus / 100))
}

// Lê config/loja (legível por qualquer usuário autenticado — ver regras).
// Se o documento não existir, é como se não houvesse promoção.
export async function lerConfigLojaCliente() {
  try {
    const snap = await getDoc(doc(db, 'config', 'loja'))
    if (!snap.exists()) return SEM_PROMO
    return { ...SEM_PROMO, ...snap.data() }
  } catch (err) {
    console.error('Erro ao ler config/loja:', err)
    return SEM_PROMO
  }
}

// Cria o pagamento no servidor e devolve a URL do checkout do Mercado Pago
// (o app redireciona o navegador para ela: Pix ou cartão, no Mercado Pago).
export async function iniciarCompraMoedas(user, pacoteId) {
  if (!user) throw new Error('Você precisa estar logado para comprar moedas.')
  const idToken = await user.getIdToken()
  const res = await fetch('/api/criar-pagamento-moedas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ pacoteId }),
  })
  const dados = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(dados.erro || 'Não foi possível iniciar o pagamento.')
  if (!dados.init_point) throw new Error('Não foi possível iniciar o pagamento.')
  return dados.init_point
}

export function formatarPreco(valor) {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
