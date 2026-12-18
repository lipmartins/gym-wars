// Helpers compartilhados das funções da pasta api/ (Vercel Serverless).
// Arquivos que começam com "_" NÃO viram endpoints — só
// criar-pagamento-moedas.js e webhook-mercadopago.js são rotas.
import admin from 'firebase-admin'
import { getFirestore } from 'firebase-admin/firestore'
import { jwtVerify, createRemoteJWKSet } from 'jose'

// Catálogo de pacotes de moedas — A ÚNICA fonte de verdade do preço.
// O cliente nunca envia preço: só o pacoteId, validado aqui no servidor.
// Manter sincronizado com PACOTES_MOEDAS_CLIENTE em src/utils/moedas.js
// (lá o catálogo é só para exibição; o preço real é este).
export const PACOTES_MOEDAS = {
  'pacote-500': { id: 'pacote-500', moedas: 500, preco: 4.9, titulo: '500 moedas Gym Wars' },
  'pacote-1200': { id: 'pacote-1200', moedas: 1200, preco: 9.9, titulo: '1.200 moedas Gym Wars' },
  'pacote-5000': { id: 'pacote-5000', moedas: 5000, preco: 29.9, titulo: '5.000 moedas Gym Wars' },
}

// (32) Busca um pacote pelo id SEM cair nas propriedades herdadas de
// Object.prototype: PACOTES_MOEDAS['__proto__'] devolve o protótipo
// (truthy!), ['constructor'] devolve a função Object e ['prototype']
// idem — um pacoteId assim passaria num `if (!pacote)` e quebraria
// depois (preço/moedas undefined) ou pior. Object.hasOwn só aceita as
// chaves próprias do catálogo; qualquer outro valor (inclusive não
// string) devolve null. Usar em TODOS os lugares que resolvem pacoteId
// vindo de fora (cliente, external_reference, documento de compra).
export function obterPacote(pacoteId) {
  if (typeof pacoteId !== 'string') return null
  return Object.hasOwn(PACOTES_MOEDAS, pacoteId) ? PACOTES_MOEDAS[pacoteId] : null
}

export const APP_URL = 'https://gym-wars-np98.vercel.app'

// Inicializa o Firebase Admin uma só vez por instância.
// A service account chega pela variável FIREBASE_SERVICE_ACCOUNT_KEY
// (o JSON da service account codificado em base64 — nunca commitar o
// valor; ele vive só nas variáveis de ambiente do Vercel).
// ATENÇÃO (firebase-admin v13+): `admin.credential` não existe mais na
// importação ESM — a credencial é `admin.cert(...)` direto — e o App não
// tem mais `.auth()`/`.firestore()`; usa-se getAuth(app)/getFirestore(app).
let adminApp = null
export function getAdmin() {
  if (adminApp) return adminApp
  // (B-9) Detalhe interno nunca vaza para o cliente: o motivo real vai
  // só para o log do servidor; quem chama recebe erro genérico.
  try {
    const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_KEY
    if (!b64) throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY não configurada')
    const serviceAccount = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'))
    adminApp = admin.initializeApp({ credential: admin.cert(serviceAccount) })
    return adminApp
  } catch (err) {
    console.error('getAdmin falhou ao inicializar o Firebase Admin:', err?.message || err)
    throw new Error('Serviço indisponível')
  }
}

export function getDb() {
  return getFirestore(getAdmin())
}

// Dia do mês em São Paulo (a promoção é mensal, no fuso do Brasil —
// o servidor da Vercel roda em UTC, então não dá para usar getDate()).
export function diaDoMesSaoPaulo() {
  return Number(
    new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric' }).format(new Date())
  )
}

// Lê a config da loja (promoção). Se o documento não existir, sem promoção.
// (B-12) Os valores passam por normalização: só o admin escreve
// config/loja, mas um erro de digitação (ex.: 2500 em vez de 25) não
// pode multiplicar as moedas entregues.
export async function lerConfigLoja() {
  try {
    const snap = await getDb().doc('config/loja').get()
    if (!snap.exists) return { promoAtiva: false, promoBonusPercentual: 0, promoDiasDoMes: [] }
    return normalizarConfigLoja(snap.data())
  } catch (err) {
    console.error('Erro ao ler config/loja:', err)
    return { promoAtiva: false, promoBonusPercentual: 0, promoDiasDoMes: [] }
  }
}

// (B-12) Bônus de promoção válido: número entre 0 e 100 (%). Qualquer
// outro valor (texto, NaN, negativo, > 100) vira 0 — nunca multiplica
// as moedas além do dobro.
export function bonusPromocaoValido(config) {
  const bonus = Number(config?.promoBonusPercentual)
  if (!Number.isFinite(bonus)) return 0
  return Math.min(100, Math.max(0, bonus))
}

// (B-12) Dias de promoção válidos: só inteiros de 1 a 31. Valores
// fora disso (0, 32, texto, decimal) são descartados.
export function diasPromocaoValidos(config) {
  const dias = Array.isArray(config?.promoDiasDoMes) ? config.promoDiasDoMes : []
  return dias.filter((d) => Number.isInteger(d) && d >= 1 && d <= 31)
}

// (B-12) Devolve a config com bônus clampado e dias filtrados.
export function normalizarConfigLoja(config) {
  return {
    ...config,
    promoAtiva: config?.promoAtiva === true,
    promoBonusPercentual: bonusPromocaoValido(config),
    promoDiasDoMes: diasPromocaoValidos(config),
  }
}

// A promoção vale nos dias do mês listados em promoDiasDoMes (ex.: [1..7]).
export function promoVigente(config) {
  if (!config?.promoAtiva) return false
  const dias = diasPromocaoValidos(config)
  if (dias.length === 0) return false
  return dias.includes(diaDoMesSaoPaulo())
}

// Moedas entregues por um pacote, já com o bônus da promoção (se vigente).
// O PREÇO nunca muda com a promoção — só a quantidade de moedas.
export function moedasDoPacote(pacote, config) {
  const bonus = promoVigente(config) ? bonusPromocaoValido(config) : 0
  // (B-12) Log no servidor sempre que a promoção aumenta as moedas —
  // facilita auditar quantas moedas extras foram entregues e por quê.
  if (bonus > 0) {
    console.log(
      `Promoção aplicada ao ${pacote.id}: +${bonus}% (base ${pacote.moedas} → ${Math.floor(pacote.moedas * (1 + bonus / 100))} moedas)`
    )
  }
  return Math.floor(pacote.moedas * (1 + bonus / 100))
}

// Valida o Firebase ID Token do header Authorization: Bearer <idToken>.
// Devolve o uid ou lança um erro com `status` (401).
//
// (B-11 — PENDENTE, deliberado) Não há checagem de revogação aqui: a
// forma do Admin SDK seria verifyIdToken(token, true), mas importar o
// módulo de auth do firebase-admin v14 carrega `jwks-rsa`, que faz
// require() do `jose` (só ESM) e derruba a função na Vercel com
// ERR_REQUIRE_ESM — foi exatamente o que já quebrou a compra em
// 10/12/2026. A única alternativa sem o Admin SDK seria a API REST do
// Identity Toolkit (accounts:lookup com access token OAuth2 gerado da
// service account), que não é um drop-in simples: exige um fluxo novo
// de autenticação servidor→Google, uma chamada extra por compra e uma
// decisão de fail-open/fail-closed. Não inventado aqui; fica pendente
// para implementação dedicada. Mitigação atual: o ID Token expira em
// ~1h, então um token revogado só vale dentro dessa janela.
//
// A verificação é feita direto com `jose` (ESM), e NÃO com
// getAuth(admin).verifyIdToken(): o módulo de auth do firebase-admin v14
// carrega `jwks-rsa`, que faz require() do `jose` (só ESM) e derruba a
// função na Vercel com ERR_REQUIRE_ESM. O `jose` aqui é importado como
// ESM, então não passa por esse caminho. A validação é a mesma que o
// Admin SDK faz: assinatura RS256 com as chaves públicas do Firebase
// Auth (JWKS, com cache e rotação), emissor e audiência do projeto.
const JWKS_FIREBASE = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
)
const PROJECT_ID = 'gym-wars-71b27'

export async function validarIdToken(req, { retornarPayload = false } = {}) {
  const header = req.headers?.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) {
    const err = new Error('Você precisa estar logado para comprar moedas.')
    err.status = 401
    throw err
  }
  try {
    const { payload } = await jwtVerify(token, JWKS_FIREBASE, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    })
    if (typeof payload.sub !== 'string' || !payload.sub) {
      throw new Error('Token sem uid (sub)')
    }
    // (34) Mesma barreira do isAuth() das regras do Firestore, mais o
    // e-mail verificado: token anônimo não é conta de verdade e conta
    // com e-mail não confirmado não compra moedas nem usa a IA paga.
    // As regras rejeitam sign_in_provider == 'anonymous' (claim ausente
    // passa lá, pelo .get com padrão — aqui idem: só o 'anonymous'
    // explícito é rejeitado; token do Firebase sempre traz a claim).
    // email_verified precisa ser true explícito (contas Google já vêm
    // verificadas). 403 = autenticado, mas não autorizado; a mensagem
    // é controlada e pode ser mostrada ao usuário (os endpoints só
    // repassam mensagens de 401/403/429).
    if (payload.firebase?.sign_in_provider === 'anonymous') {
      const err = new Error('Sessão inválida. Entre novamente no app.')
      err.status = 403
      throw err
    }
    if (payload.email_verified !== true) {
      const err = new Error('Confirme seu e-mail para continuar. Verifique sua caixa de entrada.')
      err.status = 403
      throw err
    }
    // Quem precisa conferir auth_time (ex.: exclusão de conta exige
    // reautenticação recente) pede o payload inteiro.
    return retornarPayload ? payload : payload.sub
  } catch (e) {
    // Erros de autorização (403, acima) sobem como estão — não viram
    // o 401 genérico de token inválido.
    if (e?.status === 403) throw e
    // Loga a causa real (ex.: chave do servidor inválida, token expirado)
    // — o usuário só vê a mensagem genérica, sem detalhes internos.
    console.error('validarIdToken falhou:', e?.code || '', e?.message || e)
    const err = new Error('Sessão inválida. Entre novamente no app.')
    err.status = 401
    throw err
  }
}
