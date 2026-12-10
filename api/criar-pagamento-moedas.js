// POST /api/criar-pagamento-moedas
// Cria uma preferência no Mercado Pago (Checkout Pro) para comprar moedas.
// O preço vem SEMPRE do catálogo no servidor (api/_lib.js) — o cliente só
// envia o pacoteId, nunca o preço. O crédito das moedas NÃO acontece aqui:
// só o webhook (api/webhook-mercadopago.js) credita, após o pagamento ser
// aprovado. Sem as variáveis de ambiente MP_ACCESS_TOKEN e
// FIREBASE_SERVICE_ACCOUNT_KEY (Vercel), a função devolve erro 500.
import { PACOTES_MOEDAS, APP_URL, getDb, lerConfigLoja, moedasDoPacote, validarIdToken } from './_lib.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ erro: 'Método não permitido.' })
  }
  try {
    const uid = await validarIdToken(req)

    const { pacoteId } = req.body || {}
    const pacote = PACOTES_MOEDAS[pacoteId]
    if (!pacote) {
      return res.status(400).json({ erro: 'Pacote inválido.' })
    }

    const mpToken = process.env.MP_ACCESS_TOKEN
    if (!mpToken) {
      console.error('MP_ACCESS_TOKEN não configurada')
      return res.status(500).json({ erro: 'Pagamento indisponível no momento. Tente mais tarde.' })
    }

    // Bônus da promoção vigente: aumenta as moedas entregues, nunca o preço.
    const config = await lerConfigLoja()
    const moedas = moedasDoPacote(pacote, config)

    const purchaseId = `compra_${uid}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
    const externalReference = `${uid}|${pacoteId}|${purchaseId}`

    // (AL-2) Grava a compra pendente ANTES de criar a preferência no MP:
    // se a criação da preferência falhar, a compra existe para
    // reconciliação; e o webhook sempre encontra o documento quando o
    // pagamento chegar. Se esta gravação falhar, o erro cai no catch
    // (500) e nenhuma preferência é criada.
    await getDb().doc(`compras/${purchaseId}`).set({
      uid,
      pacoteId,
      moedas,
      preco: pacote.preco,
      status: 'pendente',
      preferenceId: null,
      criadoEm: new Date().toISOString(),
    })

    const prefRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: { Authorization: `Bearer ${mpToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [{ title: pacote.titulo, quantity: 1, unit_price: pacote.preco, currency_id: 'BRL' }],
        external_reference: externalReference,
        back_urls: {
          success: `${APP_URL}/?pagamento=sucesso`,
          failure: `${APP_URL}/?pagamento=falha`,
          pending: `${APP_URL}/?pagamento=pendente`,
        },
        auto_return: 'approved',
        notification_url: `${APP_URL}/api/webhook-mercadopago`,
      }),
    })
    if (!prefRes.ok) {
      const detalhe = await prefRes.text().catch(() => '')
      console.error('Mercado Pago: falha ao criar preferência:', prefRes.status, detalhe)
      return res.status(500).json({ erro: 'Não foi possível iniciar o pagamento. Tente novamente.' })
    }
    const pref = await prefRes.json()
    if (!pref.init_point) {
      console.error('Mercado Pago: preferência sem init_point')
      return res.status(500).json({ erro: 'Não foi possível iniciar o pagamento. Tente novamente.' })
    }

    // Amarra a preferência à compra: o webhook confere preference_id.
    // Se esta gravação falhar, NÃO devolve o init_point — o pagamento
    // não poderia ser creditado depois.
    await getDb()
      .doc(`compras/${purchaseId}`)
      .set({ preferenceId: pref.id || null }, { merge: true })

    return res.status(200).json({ init_point: pref.init_point })
  } catch (err) {
    console.error('Erro em criar-pagamento-moedas:', err)
    const status = err.status || 500
    return res.status(status).json({ erro: err.message || 'Erro ao criar o pagamento.' })
  }
}
