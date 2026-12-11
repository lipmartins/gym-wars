// POST /api/webhook-mercadopago
// Recebe a notificação do Mercado Pago quando um pagamento muda de status
// e credita as moedas na conta do usuário — SÓ quando o pagamento foi
// aprovado E o valor pago confere com o preço do pacote no catálogo do
// servidor. O crédito é feito pelo Admin SDK (que ignora as regras do
// Firestore) e é idempotente: se a compra já está aprovada, não credita
// de novo.
//
// Segurança (AL-1/AL-2):
// - A origem é autenticada pela assinatura do Mercado Pago (header
//   x-signature, HMAC-SHA256 com o segredo do webhook). Sem o segredo
//   configurado (MP_WEBHOOK_SECRET) o webhook REJEITA tudo (fail closed).
// - O pagamento é amarrado à compra: confere uid, pacoteId e
//   preference_id contra o documento em compras/{purchaseId}, e a moeda
//   (BRL). Sem amarração, não credita.
// - (B-10) pagamentoId só aceito se for string de dígitos, antes de
//   qualquer uso — nunca interpolado cru na URL da API do MP.
// - Falhas transitórias (MP fora do ar, compra não encontrada, Firestore)
//   devolvem 500 para o Mercado Pago reenviar a notificação. 200 só para
//   notificações processadas, já processadas (idempotência) ou
//   definitivamente ignoráveis. Nunca devolve o token nem detalhes internos.
import { createHmac, timingSafeEqual } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { PACOTES_MOEDAS, getDb } from './_lib.js'

// Alerta de venda para o dono do app (pedido do Filipe, 11 dez 2026):
// toda compra aprovada gera uma notificação na conta do admin — só ele
// recebe, ninguém mais vê. Mesmo uid do ADMIN_UID do cliente e das regras.
const ADMIN_UID = 'ewnhjQg1kvb4Qa9FMczCwjayxsA2'

// Definitivamente ignorável (não adianta o MP reenviar) → webhook 200.
class NotificacaoIgnoravel extends Error {}
// Assinatura ausente, inválida ou expirada → webhook 401.
class AssinaturaInvalida extends Error {}
// Transitório (o MP deve reenviar) → webhook 500.
class FalhaTransitoria extends Error {}

// Janela de validade da assinatura: protege contra replay de uma
// notificação antiga com assinatura válida.
const JANELA_ASSINATURA_SEG = 300

// Valida a assinatura do Mercado Pago (x-signature + x-request-id).
// Lança AssinaturaInvalida (assinatura ausente/inválida/expirada) ou
// FalhaTransitoria (segredo não configurado — falhar fechado).
function validarAssinaturaMp(req, pagamentoId) {
  const secret = process.env.MP_WEBHOOK_SECRET
  if (!secret) {
    console.error('MP_WEBHOOK_SECRET não configurada — rejeitando webhook (fail closed)')
    throw new FalhaTransitoria('Segredo do webhook não configurado')
  }
  const signature = req.headers?.['x-signature'] || ''
  const requestId = req.headers?.['x-request-id'] || ''
  const partes = Object.fromEntries(
    String(signature)
      .split(',')
      .map((p) => {
        const i = p.indexOf('=')
        return i === -1 ? [p.trim(), ''] : [p.slice(0, i).trim(), p.slice(i + 1).trim()]
      })
  )
  const ts = partes.ts || ''
  const v1 = partes.v1 || ''
  if (!ts || !v1 || !requestId || !pagamentoId) {
    throw new AssinaturaInvalida('Assinatura ausente ou incompleta')
  }
  const tsNum = Number(ts)
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() / 1000 - tsNum) > JANELA_ASSINATURA_SEG) {
    throw new AssinaturaInvalida('Assinatura expirada ou timestamp inválido')
  }
  // String canônica conforme a documentação do Mercado Pago:
  // "id:{data.id};request-id:{x-request-id};ts:{ts};"
  const manifest = `id:${pagamentoId};request-id:${requestId};ts:${ts};`
  const esperado = createHmac('sha256', secret).update(manifest).digest('hex')
  const ok =
    esperado.length === v1.length &&
    timingSafeEqual(Buffer.from(esperado, 'utf8'), Buffer.from(v1, 'utf8'))
  if (!ok) throw new AssinaturaInvalida('Assinatura inválida')
}

export default async function handler(req, res) {
  // purchaseId fica disponível para o catch marcar tentativas suspeitas.
  let purchaseId = null
  let pagamentoId = null
  try {
    if (req.method !== 'POST') return res.status(200).json({ ok: true })

    // O MP envia { type: 'payment', data: { id } } no corpo, ou
    // topic=payment + id na query — aceite os dois formatos.
    const body = req.body || {}
    pagamentoId =
      body.data?.id ?? body.id ?? req.query?.['data.id'] ?? req.query?.id ?? null
    pagamentoId = pagamentoId == null ? null : String(pagamentoId)

    // (B-10) O id do pagamento do MP é numérico; qualquer outro formato
    // não veio do MP — rejeitar com 200 silencioso ANTES de qualquer
    // outro uso (assinatura ou URL da API), para que valores com "/",
    // "?" ou ".." nunca alterem o caminho da requisição ao MP.
    if (pagamentoId !== null && !/^\d+$/.test(pagamentoId)) {
      console.error('pagamentoId não numérico no webhook:', pagamentoId)
      return res.status(200).json({ ok: true })
    }

    // Autentica a origem ANTES de qualquer outra coisa: sem assinatura
    // válida, nada aqui dentro é confiável.
    validarAssinaturaMp(req, pagamentoId)

    const tipo = body.type || body.topic || req.query?.topic || null
    if (tipo !== 'payment' || !pagamentoId) {
      return res.status(200).json({ ok: true })
    }

    const mpToken = process.env.MP_ACCESS_TOKEN
    if (!mpToken) {
      console.error('MP_ACCESS_TOKEN não configurada (webhook)')
      throw new FalhaTransitoria('MP_ACCESS_TOKEN não configurada')
    }

    const pagRes = await fetch(`https://api.mercadopago.com/v1/payments/${pagamentoId}`, {
      headers: { Authorization: `Bearer ${mpToken}` },
    })
    if (!pagRes.ok) {
      // Transitório (MP fora do ar, pagamento ainda não visível): o MP
      // reenvia a notificação se devolvermos 500.
      console.error('Falha ao buscar pagamento no Mercado Pago:', pagRes.status)
      throw new FalhaTransitoria(`Falha ao buscar pagamento: ${pagRes.status}`)
    }
    const pagamento = await pagRes.json()

    // Só credita pagamento aprovado — pendente/recusado/cancelado não entra.
    if (pagamento.status !== 'approved') {
      return res.status(200).json({ ok: true })
    }

    // external_reference = "<uid>|<pacoteId>|<purchaseId>" (criado em
    // criar-pagamento-moedas.js). Sem ele, não dá para saber o que creditar.
    const externalReference = String(pagamento.external_reference || '')
    const [uid, pacoteId, parsedPurchaseId] = externalReference.split('|')
    const pacote = PACOTES_MOEDAS[pacoteId]
    if (!uid || !pacote || !parsedPurchaseId) {
      console.error('external_reference inválido no pagamento', pagamentoId, ':', externalReference)
      return res.status(200).json({ ok: true })
    }
    purchaseId = parsedPurchaseId

    // Confere a moeda e o valor pago com o catálogo do servidor. Se
    // divergir, NÃO credita: registra o problema na compra para
    // conferência manual.
    if (
      pagamento.currency_id !== 'BRL' ||
      Math.abs(Number(pagamento.transaction_amount) - pacote.preco) > 0.01
    ) {
      console.error(
        'Valor/moeda divergente na compra',
        purchaseId,
        '— esperado',
        pacote.preco,
        'BRL, recebido',
        pagamento.transaction_amount,
        pagamento.currency_id
      )
      // A marcação é best-effort: se o Firestore falhar aqui, o pagamento
      // continua sem crédito (o que importa) e o 200 é devolvido.
      try {
        await getDb()
          .doc(`compras/${purchaseId}`)
          .set(
            {
              status: 'valor_divergente',
              pagamentoId: String(pagamentoId),
              valorRecebido: Number(pagamento.transaction_amount),
              moedaRecebida: pagamento.currency_id || null,
            },
            { merge: true }
          )
      } catch {}
      return res.status(200).json({ ok: true })
    }

    const db = getDb()
    await db.runTransaction(async (tx) => {
      const compraRef = db.doc(`compras/${purchaseId}`)
      const compraSnap = await tx.get(compraRef)
      if (!compraSnap.exists) {
        // A compra pendente é criada antes da preferência; se não existe,
        // pode ser uma notificação que chegou antes da gravação — o MP
        // reenvia se devolvermos 500.
        throw new FalhaTransitoria(`compra ${purchaseId} não encontrada`)
      }
      const compra = compraSnap.data()
      // Amarração (AL-1): o pagamento precisa pertencer a esta compra —
      // mesmo uid, mesmo pacote e mesma preferência que gerou o checkout.
      if (
        compra.uid !== uid ||
        compra.pacoteId !== pacoteId ||
        compra.preferenceId !== pagamento.preference_id
      ) {
        throw new NotificacaoIgnoravel(
          `pagamento ${pagamentoId} não corresponde à compra ${purchaseId}`
        )
      }
      // Idempotência: o MP pode notificar mais de uma vez o mesmo pagamento.
      if (compra.status === 'aprovado') return
      const moedas = Number(compra.moedas) || pacote.moedas
      const compradorSnap = await tx.get(db.doc(`users/${uid}`))
      const nickname = compradorSnap.exists
        ? compradorSnap.data().nickname || 'um usuário'
        : 'um usuário'
      const agora = new Date().toISOString()
      tx.update(compraRef, {
        status: 'aprovado',
        pagamentoId: String(pagamentoId),
        aprovadoEm: agora,
      })
      tx.update(db.doc(`users/${uid}`), {
        moedas: FieldValue.increment(moedas),
      })
      // Alerta de venda só para o admin, na mesma transação do crédito:
      // id determinístico por compra, então reenvio do MP não duplica.
      // Se o comprador for o próprio admin, não se auto-notifica.
      if (uid !== ADMIN_UID) {
        tx.set(db.doc(`users/${ADMIN_UID}/notificacoes/compra_${purchaseId}`), {
          deUid: uid,
          tipo: 'compra_moedas',
          titulo: 'Nova compra de moedas 💰',
          texto: `@${nickname} comprou ${moedas.toLocaleString('pt-BR')} moedas por R$ ${Number(pacote.preco).toFixed(2).replace('.', ',')}.`,
          lida: false,
          criadoEm: agora,
          origemId: purchaseId,
          chaveUnica: `compra_${purchaseId}`,
          rota: 'perfil',
        })
      }
    })

    return res.status(200).json({ ok: true })
  } catch (err) {
    if (err instanceof AssinaturaInvalida) {
      console.error('Webhook ignorado (assinatura):', err.message)
      return res.status(401).json({ ok: false })
    }
    if (err instanceof NotificacaoIgnoravel) {
      // Tentativa com assinatura válida mas pagamento que não pertence à
      // compra: registra o alerta sem tocar no status da compra.
      // A marcação é best-effort e nunca pode transformar o 200 em 500.
      if (purchaseId) {
        try {
          await getDb()
            .doc(`compras/${purchaseId}`)
            .set(
              {
                alertaVinculo: {
                  motivo: err.message,
                  pagamentoId: pagamentoId ? String(pagamentoId) : null,
                  em: new Date().toISOString(),
                },
              },
              { merge: true }
            )
        } catch {}
      }
      console.error('Webhook ignorado:', err.message)
      return res.status(200).json({ ok: true })
    }
    // Falha transitória ou erro inesperado: 500 para o MP reenviar.
    console.error('Erro no webhook-mercadopago:', err)
    return res.status(500).json({ ok: false })
  }
}
