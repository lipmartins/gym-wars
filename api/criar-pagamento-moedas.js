// POST /api/criar-pagamento-moedas
// Cria uma preferência no Mercado Pago (Checkout Pro) para comprar moedas.
// O preço vem SEMPRE do catálogo no servidor (api/_lib.js) — o cliente só
// envia o pacoteId, nunca o preço. O crédito das moedas NÃO acontece aqui:
// só o webhook (api/webhook-mercadopago.js) credita, após o pagamento ser
// aprovado. Sem as variáveis de ambiente MP_ACCESS_TOKEN e
// FIREBASE_SERVICE_ACCOUNT_KEY (Vercel), a função devolve erro 500.
import { randomUUID } from 'node:crypto'
import { APP_URL, getDb, lerConfigLoja, moedasDoPacote, obterPacote, validarIdToken } from './_lib.js'

// (M-8) Rate limit: no máximo 10 criações de pagamento por hora por
// usuário. Sem ele, uma conta autenticada enche a coleção `compras/` de
// pendentes e cria milhares de preferências no Mercado Pago.
const LIMITE_CRIACOES_POR_HORA = 10
const JANELA_RATE_LIMIT_MS = 60 * 60 * 1000

// (M-8) Idempotência: uma compra pendente do mesmo (uid, pacoteId)
// criada há menos de 5 minutos devolve a mesma preferência, em vez de
// criar outra — cobre duplo clique e retry do app.
const JANELA_IDEMPOTENCIA_MS = 5 * 60 * 1000

// init_point padrão do Checkout Pro para um preference_id — usado só
// para compras pendentes antigas, gravadas antes de o init_point passar
// a ser salvo no documento (ver abaixo).
function initPointDaPreferencia(preferenceId) {
  return `https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=${preferenceId}`
}

// (M-8) Procura uma compra pendente recente do mesmo usuário e pacote.
// Só usa filtros de igualdade (uid, pacoteId, status), que o Firestore
// resolve com os índices simples — sem índice composto. O filtro de
// tempo é feito em código, sobre no máximo 10 documentos.
async function buscarCompraPendenteRecente(db, uid, pacoteId) {
  const snap = await db
    .collection('compras')
    .where('uid', '==', uid)
    .where('pacoteId', '==', pacoteId)
    .where('status', '==', 'pendente')
    .limit(10)
    .get()
  const agora = Date.now()
  let maisRecente = null
  snap.forEach((doc) => {
    const dados = doc.data() || {}
    const criadoEm = Date.parse(dados.criadoEm || '')
    if (!Number.isFinite(criadoEm)) return
    if (agora - criadoEm > JANELA_IDEMPOTENCIA_MS) return
    if (!dados.preferenceId) return
    if (!maisRecente || criadoEm > Date.parse(maisRecente.criadoEm || '')) {
      maisRecente = dados
    }
  })
  return maisRecente
}

// (M-8) Rate limit por uid, com janela deslizante de 1h, guardado em
// `rateLimits/criar-pagamento-moedas_{uid}`. A contagem é feita numa
// transação (ler + incrementar atômicos), para chamadas simultâneas não
// furarem o limite. O Admin SDK ignora as regras do Firestore, então
// nenhuma regra precisa permitir esta escrita — e nenhum cliente escreve
// aqui (só o servidor conhece o documento).
// Lança erro com status 429 quando o limite estoura.
async function aplicarRateLimit(db, uid) {
  const ref = db.doc(`rateLimits/criar-pagamento-moedas_${uid}`)
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const agora = Date.now()
    const dados = snap.exists ? snap.data() || {} : {}
    const janelaInicio = Date.parse(dados.janelaInicio || '')
    const janelaValida = Number.isFinite(janelaInicio) && agora - janelaInicio < JANELA_RATE_LIMIT_MS
    const contagem = janelaValida ? Number(dados.contagem) || 0 : 0
    if (contagem >= LIMITE_CRIACOES_POR_HORA) {
      const err = new Error('Muitas tentativas de pagamento. Aguarde um pouco e tente novamente.')
      err.status = 429
      throw err
    }
    tx.set(ref, {
      janelaInicio: janelaValida ? dados.janelaInicio : new Date(agora).toISOString(),
      contagem: contagem + 1,
      atualizadoEm: new Date(agora).toISOString(),
    })
  })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ erro: 'Método não permitido.' })
  }
  try {
    const uid = await validarIdToken(req)

    const { pacoteId } = req.body || {}
    // (32) obterPacote rejeita __proto__/constructor/prototype e
    // qualquer id fora do catálogo (Object.hasOwn em _lib.js).
    const pacote = obterPacote(pacoteId)
    if (!pacote) {
      return res.status(400).json({ erro: 'Pacote inválido.' })
    }

    const mpToken = process.env.MP_ACCESS_TOKEN
    if (!mpToken) {
      console.error('MP_ACCESS_TOKEN não configurada')
      return res.status(500).json({ erro: 'Pagamento indisponível no momento. Tente mais tarde.' })
    }

    const db = getDb()

    // (M-8) Idempotência ANTES do rate limit: um replay (duplo clique,
    // retry) devolve a preferência existente sem gastar a cota.
    const existente = await buscarCompraPendenteRecente(db, uid, pacoteId)
    if (existente) {
      console.log(`Compra pendente recente reutilizada: uid ${uid}, pacote ${pacoteId}`)
      return res.status(200).json({
        init_point: existente.initPoint || initPointDaPreferencia(existente.preferenceId),
      })
    }

    // (M-8) Rate limit: 10 criações/hora por usuário.
    await aplicarRateLimit(db, uid)

    // Bônus da promoção vigente: aumenta as moedas entregues, nunca o preço.
    const config = await lerConfigLoja()
    const moedas = moedasDoPacote(pacote, config)

    // (B-13) purchaseId com entropia criptográfica: crypto.randomUUID()
    // em vez de Date.now() + Math.random() (previsível em parte e sem
    // CSPRNG). O UUID é válido como id de documento do Firestore e o
    // formato do external_reference (uid|pacoteId|purchaseId, separado
    // por "|", sem "|" dentro do UUID) é preservado para o webhook.
    const purchaseId = `compra_${uid}_${randomUUID()}`
    const externalReference = `${uid}|${pacoteId}|${purchaseId}`

    // (AL-2) Grava a compra pendente ANTES de criar a preferência no MP:
    // se a criação da preferência falhar, a compra existe para
    // reconciliação; e o webhook sempre encontra o documento quando o
    // pagamento chegar. Se esta gravação falhar, o erro cai no catch
    // (500) e nenhuma preferência é criada.
    await db.doc(`compras/${purchaseId}`).set({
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
        // Retorno direto para a Loja (rota atual). Preferências antigas
        // apontam para /?pagamento=... e o app redireciona para cá.
        back_urls: {
          success: `${APP_URL}/loja?pagamento=sucesso`,
          failure: `${APP_URL}/loja?pagamento=falha`,
          pending: `${APP_URL}/loja?pagamento=pendente`,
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
    // O init_point também é salvo, para a idempotência (M-8) devolver a
    // mesma preferência sem recriá-la. Se esta gravação falhar, NÃO
    // devolve o init_point — o pagamento não poderia ser creditado depois.
    await db
      .doc(`compras/${purchaseId}`)
      .set({ preferenceId: pref.id || null, initPoint: pref.init_point }, { merge: true })

    return res.status(200).json({ init_point: pref.init_point })
  } catch (err) {
    console.error('Erro em criar-pagamento-moedas:', err)
    const status = err.status || 500
    // (B-9) Nunca devolver err.message cru ao cliente: só as mensagens
    // 401 (sessão, já genéricas), 403 (anônimo/e-mail não verificado,
    // item 34) e 429 (rate limit, texto controlado) são seguras;
    // qualquer outro erro vira mensagem genérica. O detalhe real fica
    // só no log do servidor, acima.
    const mensagem =
      status === 401 || status === 403 || status === 429
        ? err.message || 'Erro ao criar o pagamento.'
        : 'Não foi possível criar o pagamento. Tente novamente.'
    return res.status(status).json({ erro: mensagem })
  }
}
