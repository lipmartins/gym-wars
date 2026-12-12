// POST /api/webhook-mercadopago
// Recebe a notificação do Mercado Pago quando um pagamento muda de status
// e credita as moedas na conta do usuário — SÓ quando o pagamento foi
// aprovado E o valor pago confere com o preço do pacote no catálogo do
// servidor. O crédito é feito pelo Admin SDK (que ignora as regras do
// Firestore) e é idempotente: se a compra já está aprovada, não credita
// de novo.
//
// Máquina de estados da compra (compras/{purchaseId}.status):
//   pendente ──aprovado──▶ aprovado ──refunded/charged_back──▶ estornado
//      │                      ▲                                   │
//      ├─valor errado─▶ valor_divergente ──aprovado correto───────┘
//      └─sem doc do usuário/compra─▶ pendente_credito ──replay──▶ aprovado
//   estornado é terminal: replay de "aprovado" depois do estorno NÃO
//   credita de novo. valor_divergente NUNCA sobrescreve aprovado/
//   estornado (item 30) — vira só um alerta no documento.
//
// (29) Estorno/chargeback revoga as moedas creditadas (moedasCreditadas
// gravado no crédito), na mesma transação que marca a compra como
// estornada — idempotente, reenvio não revoga duas vezes. ESCOLHA: o
// saldo nunca fica negativo; revoga no máximo o saldo atual e o que já
// foi gasto fica registrado em moedasNaoRevogadas para conferência
// manual (saldo negativo quebraria as premissas da loja/cliente e o
// usuário pode nunca mais comprar). O admin é notificado no mesmo
// padrão do alerta de venda (notificação com id determinístico).
//
// (31) Compra paga sem crédito não vira 500 eterno: doc do usuário
// ausente ou compra não encontrada viram pendente_credito/registro de
// pendência + alerta ao admin + 200 ao MP (sem retry infinito, sem
// perder o registro); um replay posterior credita se o doc aparecer.
// preferenceId nulo na compra (falha entre criar a preferência e
// gravá-la) não bloqueia o crédito: o vínculo é uid+pacote+
// external_reference (purchaseId com UUID) + valor conferido, e a
// preferência é preenchida a partir do pagamento. Só é rejeitado o
// desencontro quando os DOIS lados têm preferenceId e eles diferem.
//
// Segurança (AL-1/AL-2):
// - A origem é autenticada pela assinatura do Mercado Pago (header
//   x-signature, HMAC-SHA256 com o segredo do webhook). Sem o segredo
//   configurado (MP_WEBHOOK_SECRET) o webhook REJEITA tudo (fail closed).
// - O pagamento é amarrado à compra: confere uid, pacoteId e
//   preference_id contra o documento em compras/{purchaseId}, e a moeda
//   (BRL). Sem amarração, não credita nem revoga.
// - (B-10) pagamentoId só aceito se for string de dígitos, antes de
//   qualquer uso — nunca interpolado cru na URL da API do MP.
// - (32) pacoteId resolvido com obterPacote (Object.hasOwn): rejeita
//   __proto__/constructor/prototype vindos do external_reference.
// - Falhas transitórias (MP fora do ar, Firestore) devolvem 500 para o
//   Mercado Pago reenviar a notificação. 200 para notificações
//   processadas, já processadas (idempotência), definitivamente
//   ignoráveis ou irrecuperáveis já registradas como pendência. Nunca
//   devolve o token nem detalhes internos.
import { createHmac, timingSafeEqual } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { getDb, obterPacote } from './_lib.js'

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

// Notificação para o admin, mesmo formato do alerta de venda. O id é
// determinístico por compra/tipo, então reenvio do MP não duplica.
// Deve ser chamada dentro da transação, depois de todas as leituras.
function notificarAdmin(tx, db, { id, deUid, tipo, titulo, texto, origemId, agora }) {
  tx.set(db.doc(`users/${ADMIN_UID}/notificacoes/${id}`), {
    deUid,
    tipo,
    titulo,
    texto,
    lida: false,
    criadoEm: agora,
    origemId,
    chaveUnica: id,
    rota: 'perfil',
  })
}

// Amarração pagamento↔compra (AL-1 + item 31): uid e pacote precisam
// bater sempre. preferenceId só reprova quando os dois lados o têm e
// diferem — compra com preferenceId nulo (falha ao gravar a preferência
// criada) ou pagamento sem preference_id não bloqueiam, porque o
// external_reference já traz o purchaseId (UUID) e o valor é conferido
// contra o catálogo; a preferência é preenchida no crédito.
function vinculoOk(compra, uid, pacoteId, pagamento) {
  if (compra.uid !== uid || compra.pacoteId !== pacoteId) return false
  if (compra.preferenceId && pagamento.preference_id) {
    return compra.preferenceId === pagamento.preference_id
  }
  return true
}

// A compra já foi creditada alguma vez? aprovadoEm/moedasCreditadas só
// são gravados na mesma transação do crédito, então qualquer um dos
// três sinais prova o crédito — inclusive compra antiga cujo status foi
// sobrescrito para valor_divergente pelo bug do item 30.
function jaCreditada(compra) {
  return (
    compra.status === 'aprovado' ||
    Boolean(compra.aprovadoEm) ||
    Number(compra.moedasCreditadas) > 0
  )
}

// Moedas a creditar: as gravadas na compra (já com bônus de promoção),
// com teto de sanidade de 2× o pacote (o bônus é clampado em 100% em
// _lib.js) para um documento adulterado não creditar valor absurdo.
function moedasDaCompra(compra, pacote) {
  const gravadas = Math.floor(Number(compra?.moedas))
  if (!Number.isFinite(gravadas) || gravadas <= 0) return pacote.moedas
  return Math.min(gravadas, pacote.moedas * 2)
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

    // external_reference = "<uid>|<pacoteId>|<purchaseId>" (criado em
    // criar-pagamento-moedas.js). Sem ele, não dá para saber o que
    // creditar/revogar. (32) obterPacote rejeita __proto__ etc.
    const externalReference = String(pagamento.external_reference || '')
    const [uid, pacoteId, parsedPurchaseId] = externalReference.split('|')
    const pacote = obterPacote(pacoteId)
    if (!uid || !pacote || !parsedPurchaseId) {
      console.error('external_reference inválido no pagamento', pagamentoId, ':', externalReference)
      return res.status(200).json({ ok: true })
    }
    purchaseId = parsedPurchaseId

    const db = getDb()
    const compraRef = db.doc(`compras/${purchaseId}`)
    const agora = new Date().toISOString()
    const statusMp = pagamento.status
    const valor = Number(pagamento.transaction_amount)
    const valorEstornado = Number(pagamento.transaction_amount_refunded) || 0

    // (29) Estorno total / chargeback: revoga o que foi creditado.
    // Inclui pagamento ainda "approved" mas com o valor todo estornado.
    const estornoTotal =
      statusMp === 'refunded' ||
      statusMp === 'charged_back' ||
      (statusMp === 'approved' && valor > 0 && valorEstornado >= valor - 0.01)

    if (estornoTotal) {
      await db.runTransaction(async (tx) => {
        const compraSnap = await tx.get(compraRef)
        const compradorSnap = await tx.get(db.doc(`users/${uid}`))
        const nickname = compradorSnap.exists
          ? compradorSnap.data().nickname || uid
          : uid

        if (!compraSnap.exists) {
          // (29/31) Estorno de compra sem registro: nada a revogar com
          // segurança (não sabemos se houve crédito), mas o fato fica
          // registrado e o admin é avisado para conferir à mão. 200 ao
          // MP: reenviar não criaria o documento que falta.
          tx.set(compraRef, {
            uid,
            pacoteId,
            moedas: pacote.moedas,
            preco: pacote.preco,
            status: 'estornado',
            motivoEstorno: statusMp,
            pagamentoId: String(pagamentoId),
            preferenceId: pagamento.preference_id || null,
            estornadoEm: agora,
            criadoEm: agora,
            registroOrigem: 'webhook_estorno_sem_compra',
          })
          notificarAdmin(tx, db, {
            id: `estorno_${purchaseId}`,
            deUid: uid,
            tipo: 'estorno_moedas',
            titulo: 'Estorno sem registro de compra ⚠️',
            texto: `Pagamento ${pagamentoId} (${statusMp}) de @${nickname} foi estornado, mas a compra não existia no banco. Conferir se houve crédito manual de moedas.`,
            origemId: purchaseId,
            agora,
          })
          return
        }

        const compra = compraSnap.data()
        if (!vinculoOk(compra, uid, pacoteId, pagamento)) {
          throw new NotificacaoIgnoravel(
            `estorno ${pagamentoId} não corresponde à compra ${purchaseId}`
          )
        }
        // Idempotência: já estornada (ou estorno já processado) não
        // revoga de novo, mesmo com reenvio do MP.
        if (compra.status === 'estornado' || compra.estornadoEm) return

        const creditadas = jaCreditada(compra)
          ? Number(compra.moedasCreditadas) > 0
            ? Math.floor(Number(compra.moedasCreditadas))
            : moedasDaCompra(compra, pacote)
          : 0
        // ESCOLHA (29): saldo nunca negativo — revoga até o saldo
        // atual; o restante (já gasto) fica em moedasNaoRevogadas.
        const saldo = compradorSnap.exists ? Number(compradorSnap.data().moedas) || 0 : 0
        const revogar = Math.min(Math.max(saldo, 0), creditadas)
        const naoRevogadas = creditadas - revogar

        tx.update(compraRef, {
          status: 'estornado',
          motivoEstorno: statusMp,
          pagamentoEstornoId: String(pagamentoId),
          estornadoEm: agora,
          moedasRevogadas: revogar,
          moedasNaoRevogadas: naoRevogadas,
        })
        if (revogar > 0) {
          tx.update(db.doc(`users/${uid}`), {
            moedas: FieldValue.increment(-revogar),
          })
        }
        // Só notifica se havia moedas em jogo; estorno de compra nunca
        // creditada (pendente/divergente) é só marcação de status.
        if (creditadas > 0) {
          notificarAdmin(tx, db, {
            id: `estorno_${purchaseId}`,
            deUid: uid,
            tipo: 'estorno_moedas',
            titulo: 'Compra estornada ↩️',
            texto:
              `@${nickname} teve a compra de ${creditadas.toLocaleString('pt-BR')} moedas estornada (${statusMp}). ` +
              `Revogadas ${revogar.toLocaleString('pt-BR')} moedas` +
              (naoRevogadas > 0
                ? `; ${naoRevogadas.toLocaleString('pt-BR')} já tinham sido gastas e NÃO foram revogadas (saldo não fica negativo).`
                : '.'),
            origemId: purchaseId,
            agora,
          })
        }
      })
      return res.status(200).json({ ok: true })
    }

    // (29) Mediação (disputa/chargeback aberto) e estorno parcial: o
    // dinheiro ainda não voltou de vez, então NÃO revoga nem credita —
    // registra o alerta e avisa o admin uma única vez. O desfecho
    // (refunded/charged_back ou volta a approved) chega em outra
    // notificação e cai nos caminhos normais.
    const estornoParcial = statusMp === 'approved' && valorEstornado > 0
    if (statusMp === 'in_mediation' || estornoParcial) {
      await db.runTransaction(async (tx) => {
        const compraSnap = await tx.get(compraRef)
        if (!compraSnap.exists) {
          console.error('Mediação/estorno parcial sem compra', purchaseId, statusMp)
          return
        }
        const compra = compraSnap.data()
        if (!vinculoOk(compra, uid, pacoteId, pagamento)) {
          throw new NotificacaoIgnoravel(
            `pagamento ${pagamentoId} não corresponde à compra ${purchaseId}`
          )
        }
        const campoAlerta = estornoParcial ? 'alertaEstornoParcial' : 'alertaMediacao'
        if (compra[campoAlerta]) return // já alertado; não reseta a notificação
        const compradorSnap = await tx.get(db.doc(`users/${uid}`))
        const nickname = compradorSnap.exists
          ? compradorSnap.data().nickname || uid
          : uid
        const atualizacao = {
          [campoAlerta]: {
            statusMp,
            pagamentoId: String(pagamentoId),
            valorEstornado,
            em: agora,
          },
        }
        // Estorno parcial antes do crédito: não credita moedas de um
        // pagamento parcialmente devolvido; vira pendência tratável.
        if (estornoParcial && !jaCreditada(compra) && compra.status !== 'estornado') {
          atualizacao.status = 'pendente_credito'
          atualizacao.motivoPendencia = 'estorno_parcial'
          atualizacao.pendenciaEm = agora
          atualizacao.pagamentoId = String(pagamentoId)
        }
        tx.update(compraRef, atualizacao)
        notificarAdmin(tx, db, {
          id: `${estornoParcial ? 'estorno_parcial' : 'mediacao'}_${purchaseId}`,
          deUid: uid,
          tipo: 'estorno_moedas',
          titulo: estornoParcial ? 'Estorno parcial ⚠️' : 'Compra em mediação ⚠️',
          texto: `A compra de @${nickname} (${pacote.titulo}) está em ${statusMp} no Mercado Pago. Nenhuma moeda foi creditada ou revogada automaticamente; acompanhar o desfecho.`,
          origemId: purchaseId,
          agora,
        })
      })
      return res.status(200).json({ ok: true })
    }

    // Pendente/recusado/cancelado/em processo não credita nem revoga.
    if (statusMp !== 'approved') {
      return res.status(200).json({ ok: true })
    }

    // Confere a moeda e o valor pago com o catálogo do servidor. Se
    // divergir, NÃO credita. (30) A marcação é transacional e nunca
    // sobrescreve compra aprovada/estornada: antes, um valor_divergente
    // tardio rebaixava a compra aprovada e o reenvio genuíno creditava
    // as moedas pela segunda vez.
    if (pagamento.currency_id !== 'BRL' || Math.abs(valor - pacote.preco) > 0.01) {
      console.error(
        'Valor/moeda divergente na compra',
        purchaseId,
        '— esperado',
        pacote.preco,
        'BRL, recebido',
        pagamento.transaction_amount,
        pagamento.currency_id
      )
      await db.runTransaction(async (tx) => {
        const compraSnap = await tx.get(compraRef)
        if (!compraSnap.exists) {
          // Sem registro prévio: grava o fato para conferência manual
          // (sem crédito) em vez de perder a informação.
          tx.set(compraRef, {
            uid,
            pacoteId,
            moedas: pacote.moedas,
            preco: pacote.preco,
            status: 'valor_divergente',
            pagamentoId: String(pagamentoId),
            valorRecebido: Number.isFinite(valor) ? valor : null,
            moedaRecebida: pagamento.currency_id || null,
            preferenceId: pagamento.preference_id || null,
            criadoEm: agora,
            registroOrigem: 'webhook_valor_divergente_sem_compra',
          })
          return
        }
        const compra = compraSnap.data()
        if (!vinculoOk(compra, uid, pacoteId, pagamento)) {
          throw new NotificacaoIgnoravel(
            `pagamento ${pagamentoId} não corresponde à compra ${purchaseId}`
          )
        }
        if (jaCreditada(compra) || compra.status === 'estornado') {
          // Compra já resolvida: status intocado, só o alerta.
          tx.update(compraRef, {
            alertaValorDivergente: {
              pagamentoId: String(pagamentoId),
              valorRecebido: Number.isFinite(valor) ? valor : null,
              moedaRecebida: pagamento.currency_id || null,
              em: agora,
            },
          })
          return
        }
        tx.update(compraRef, {
          status: 'valor_divergente',
          pagamentoId: String(pagamentoId),
          valorRecebido: Number.isFinite(valor) ? valor : null,
          moedaRecebida: pagamento.currency_id || null,
        })
      })
      return res.status(200).json({ ok: true })
    }

    // Crédito (transação: leitura da compra/usuário + escrita atômicas;
    // notificações simultâneas do MP serializam e a segunda vê o status
    // já aprovado — sem crédito duplo, item 30).
    await db.runTransaction(async (tx) => {
      const compraSnap = await tx.get(compraRef)
      const compradorSnap = await tx.get(db.doc(`users/${uid}`))
      const nickname = compradorSnap.exists
        ? compradorSnap.data().nickname || 'um usuário'
        : 'um usuário'
      const moedas = moedasDaCompra(compraSnap.exists ? compraSnap.data() : null, pacote)

      if (!compraSnap.exists) {
        // (31) Pagamento aprovado sem documento de compra: em vez de
        // 500 eterno esperando um doc que não vem (a compra é gravada
        // ANTES da preferência), registra a pendência com todos os
        // dados do pagamento, avisa o admin e responde 200. Se um
        // replay chegar depois, o caminho normal credita a partir
        // deste registro.
        tx.set(compraRef, {
          uid,
          pacoteId,
          moedas,
          preco: pacote.preco,
          status: 'pendente_credito',
          motivoPendencia: 'compra_nao_encontrada',
          pagamentoId: String(pagamentoId),
          preferenceId: pagamento.preference_id || null,
          pendenciaEm: agora,
          criadoEm: agora,
          registroOrigem: 'webhook_sem_compra',
        })
        notificarAdmin(tx, db, {
          id: `pendencia_${purchaseId}`,
          deUid: uid,
          tipo: 'pendencia_credito',
          titulo: 'Compra paga sem registro ⚠️',
          texto: `@${nickname} pagou ${pacote.titulo} (pagamento ${pagamentoId}), mas a compra não existia no banco. Moedas NÃO creditadas; conferir e creditar manualmente se for o caso.`,
          origemId: purchaseId,
          agora,
        })
        return
      }

      const compra = compraSnap.data()
      // Amarração (AL-1): o pagamento precisa pertencer a esta compra.
      if (!vinculoOk(compra, uid, pacoteId, pagamento)) {
        throw new NotificacaoIgnoravel(
          `pagamento ${pagamentoId} não corresponde à compra ${purchaseId}`
        )
      }
      // Idempotência (30): já creditada não credita de novo — nem se o
      // status tiver sido rebaixado para valor_divergente pelo bug
      // antigo (nesse caso restaura o status, sem novo crédito).
      if (jaCreditada(compra)) {
        if (compra.status !== 'aprovado' && compra.status !== 'estornado') {
          tx.update(compraRef, { status: 'aprovado' })
        }
        return
      }
      // Estornada é terminal: replay de aprovado não ressuscita crédito.
      if (compra.status === 'estornado') return

      if (!compradorSnap.exists) {
        // (31) Usuário pagou mas o documento users/{uid} não existe
        // (conta apagada ou perfil ainda não criado). Antes o
        // tx.update lançava e o MP reenviava para sempre. Agora vira
        // pendência registrada + alerta ao admin + 200; se o doc
        // aparecer e houver replay, credita normalmente. Não criamos
        // um users/{uid} mínimo aqui: o cadastro do app poderia
        // sobrescrevê-lo e apagar as moedas, ou quebrar telas que
        // esperam o perfil completo.
        tx.update(compraRef, {
          status: 'pendente_credito',
          motivoPendencia: 'usuario_nao_encontrado',
          pagamentoId: String(pagamentoId),
          preferenceId: compra.preferenceId || pagamento.preference_id || null,
          pendenciaEm: agora,
        })
        notificarAdmin(tx, db, {
          id: `pendencia_${purchaseId}`,
          deUid: uid,
          tipo: 'pendencia_credito',
          titulo: 'Compra paga sem usuário ⚠️',
          texto: `Pagamento ${pagamentoId} de ${pacote.titulo} aprovado, mas o usuário ${uid} não tem documento no banco. Moedas NÃO creditadas; conferir e creditar manualmente se for o caso.`,
          origemId: purchaseId,
          agora,
        })
        return
      }

      tx.update(compraRef, {
        status: 'aprovado',
        pagamentoId: String(pagamentoId),
        aprovadoEm: agora,
        moedasCreditadas: moedas,
        creditadoEm: agora,
        // (31) Preenche a preferência que faltava (ver vinculoOk).
        preferenceId: compra.preferenceId || pagamento.preference_id || null,
        motivoPendencia: FieldValue.delete(),
        pendenciaEm: FieldValue.delete(),
      })
      tx.update(db.doc(`users/${uid}`), {
        moedas: FieldValue.increment(moedas),
      })
      // Alerta de venda só para o admin, na mesma transação do crédito:
      // id determinístico por compra, então reenvio do MP não duplica.
      // Se o comprador for o próprio admin, não se auto-notifica.
      if (uid !== ADMIN_UID) {
        notificarAdmin(tx, db, {
          id: `compra_${purchaseId}`,
          deUid: uid,
          tipo: 'compra_moedas',
          titulo: 'Nova compra de moedas 💰',
          texto: `@${nickname} comprou ${moedas.toLocaleString('pt-BR')} moedas por R$ ${Number(pacote.preco).toFixed(2).replace('.', ',')}.`,
          origemId: purchaseId,
          agora,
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
      // update (não set) para não criar documento fantasma se a compra
      // não existir; a marcação é best-effort e nunca vira 500.
      if (purchaseId) {
        try {
          await getDb()
            .doc(`compras/${purchaseId}`)
            .update({
              alertaVinculo: {
                motivo: err.message,
                pagamentoId: pagamentoId ? String(pagamentoId) : null,
                em: new Date().toISOString(),
              },
            })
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
