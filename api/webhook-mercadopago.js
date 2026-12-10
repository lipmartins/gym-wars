// POST /api/webhook-mercadopago
// Recebe a notificação do Mercado Pago quando um pagamento muda de status
// e credita as moedas na conta do usuário — SÓ quando o pagamento foi
// aprovado E o valor pago confere com o preço do pacote no catálogo do
// servidor. O crédito é feito pelo Admin SDK (que ignora as regras do
// Firestore) e é idempotente: se a compra já está aprovada, não credita
// de novo. O Mercado Pago reenvia a notificação se demorarmos — por isso
// a função responde HTTP 200 rápido em todos os casos (inclusive quando
// ignora a notificação). Nunca devolve o token nem detalhes internos.
import admin from 'firebase-admin'
import { PACOTES_MOEDAS, getDb } from './_lib.js'

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return res.status(200).json({ ok: true })

    // O MP envia { type: 'payment', data: { id } } no corpo, ou
    // topic=payment + id na query — aceite os dois formatos.
    const body = req.body || {}
    const tipo = body.type || body.topic || req.query?.topic || null
    const pagamentoId = body.data?.id || body.id || req.query?.id || null
    if (tipo !== 'payment' || !pagamentoId) {
      return res.status(200).json({ ok: true })
    }

    const mpToken = process.env.MP_ACCESS_TOKEN
    if (!mpToken) {
      console.error('MP_ACCESS_TOKEN não configurada (webhook)')
      return res.status(200).json({ ok: true })
    }

    const pagRes = await fetch(`https://api.mercadopago.com/v1/payments/${pagamentoId}`, {
      headers: { Authorization: `Bearer ${mpToken}` },
    })
    if (!pagRes.ok) {
      console.error('Falha ao buscar pagamento no Mercado Pago:', pagRes.status)
      return res.status(200).json({ ok: true })
    }
    const pagamento = await pagRes.json()

    // Só credita pagamento aprovado — pendente/recusado/cancelado não entra.
    if (pagamento.status !== 'approved') {
      return res.status(200).json({ ok: true })
    }

    // external_reference = "<uid>|<pacoteId>|<purchaseId>" (criado em
    // criar-pagamento-moedas.js). Sem ele, não dá para saber o que creditar.
    const externalReference = String(pagamento.external_reference || '')
    const [uid, pacoteId, purchaseId] = externalReference.split('|')
    const pacote = PACOTES_MOEDAS[pacoteId]
    if (!uid || !pacote || !purchaseId) {
      console.error('external_reference inválido no pagamento', pagamentoId, ':', externalReference)
      return res.status(200).json({ ok: true })
    }

    // Confere o valor pago com o preço do catálogo do servidor. Se divergir,
    // NÃO credita: registra o problema na compra para conferência manual.
    if (Math.abs(Number(pagamento.transaction_amount) - pacote.preco) > 0.01) {
      console.error(
        'Valor divergente na compra',
        purchaseId,
        '— esperado',
        pacote.preco,
        'recebido',
        pagamento.transaction_amount
      )
      await getDb()
        .doc(`compras/${purchaseId}`)
        .set(
          {
            status: 'valor_divergente',
            pagamentoId: String(pagamentoId),
            valorRecebido: Number(pagamento.transaction_amount),
          },
          { merge: true }
        )
        .catch(() => {})
      return res.status(200).json({ ok: true })
    }

    const db = getDb()
    await db.runTransaction(async (tx) => {
      const compraRef = db.doc(`compras/${purchaseId}`)
      const compraSnap = await tx.get(compraRef)
      if (!compraSnap.exists) {
        // A compra pendente é criada antes de devolver o checkout; se não
        // existe, algo está errado — não invente dados, só registre.
        throw new Error(`compra ${purchaseId} não encontrada`)
      }
      // Idempotência: o MP pode notificar mais de uma vez o mesmo pagamento.
      if (compraSnap.data().status === 'aprovado') return
      const moedas = Number(compraSnap.data().moedas) || pacote.moedas
      tx.update(compraRef, {
        status: 'aprovado',
        pagamentoId: String(pagamentoId),
        aprovadoEm: new Date().toISOString(),
      })
      tx.update(db.doc(`users/${uid}`), {
        moedas: admin.firestore.FieldValue.increment(moedas),
      })
    })

    return res.status(200).json({ ok: true })
  } catch (err) {
    // Nunca quebre o webhook: o MP reenvia a notificação depois.
    console.error('Erro no webhook-mercadopago:', err)
    return res.status(200).json({ ok: true })
  }
}
