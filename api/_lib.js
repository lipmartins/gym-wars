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
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_KEY
  if (!b64) throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY não configurada')
  const serviceAccount = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'))
  adminApp = admin.initializeApp({ credential: admin.cert(serviceAccount) })
  return adminApp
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
export async function lerConfigLoja() {
  try {
    const snap = await getDb().doc('config/loja').get()
    if (!snap.exists) return { promoAtiva: false, promoBonusPercentual: 0, promoDiasDoMes: [] }
    return snap.data()
  } catch (err) {
    console.error('Erro ao ler config/loja:', err)
    return { promoAtiva: false, promoBonusPercentual: 0, promoDiasDoMes: [] }
  }
}

// A promoção vale nos dias do mês listados em promoDiasDoMes (ex.: [1..7]).
export function promoVigente(config) {
  if (!config?.promoAtiva) return false
  const dias = Array.isArray(config.promoDiasDoMes) ? config.promoDiasDoMes : []
  if (dias.length === 0) return false
  return dias.includes(diaDoMesSaoPaulo())
}

// Moedas entregues por um pacote, já com o bônus da promoção (se vigente).
// O PREÇO nunca muda com a promoção — só a quantidade de moedas.
export function moedasDoPacote(pacote, config) {
  const bonus = promoVigente(config) ? Number(config.promoBonusPercentual || 0) : 0
  return Math.floor(pacote.moedas * (1 + bonus / 100))
}

// Valida o Firebase ID Token do header Authorization: Bearer <idToken>.
// Devolve o uid ou lança um erro com `status` (401).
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

export async function validarIdToken(req) {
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
    return payload.sub
  } catch (e) {
    // Loga a causa real (ex.: chave do servidor inválida, token expirado)
    // — o usuário só vê a mensagem genérica, sem detalhes internos.
    console.error('validarIdToken falhou:', e?.code || '', e?.message || e)
    const err = new Error('Sessão inválida. Entre novamente no app.')
    err.status = 401
    throw err
  }
}
