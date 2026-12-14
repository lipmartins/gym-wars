// POST|GET /api/lembretes-checkin — disparador do lembrete
// inteligente de check-in (pedido do dono, 14 dez 2026).
//
// Chamado periodicamente por agendamento EXTERNO (a cada ~15 min; NÃO
// depende de cron da Vercel). A cada chamada, para cada usuário com
// token FCM e padrão de horário calculado (>= 5 check-ins com hora,
// ver src/utils/lembreteCheckin.js), envia o aviso no celular se:
//   - hoje (America/Sao_Paulo) é dia típico de treino dele;
//   - agora está 30–60 min antes do horário típico;
//   - ele ainda não fez check-in hoje;
//   - nenhum lembrete já foi enviado hoje (marca no documento
//     privado, reivindicada em transação antes de enviar — duas
//     chamadas simultâneas não duplicam o aviso).
// Tokens inválidos (app desinstalado/permissão revogada) são
// removidos da subcoleção. Logs e resposta só com CONTAGENS — nenhum
// dado pessoal.
//
// Segurança: exige o header `x-lembretes-secret` igual à variável
// LEMBRETES_SECRET (comparação em tempo constante, mesmo padrão do
// ALERTAS_VENDA_SECRET). Sem a variável, rejeita tudo (fail closed).
//
// Parâmetros de teste (só com o segredo):
//   ?seco=1                    → não envia nem marca; só conta quem
//                                receberia (para conferir a janela).
//   ?simular=AAAA-MM-DDTHH:MM  → finge esse instante de São Paulo
//                                (para testar fora do horário típico).
//
// Teto de varredura por chamada: 500 tokens / 200 usuários — protege
// tempo e custo; se passar disso, `truncado: true` na resposta e o
// restante fica para a próxima chamada (a base atual é pequena).
import { timingSafeEqual } from 'node:crypto'
import { getMessaging } from 'firebase-admin/messaging'
import { getAdmin, getDb, APP_URL } from './_lib.js'
import {
  agoraSaoPaulo,
  calcularPadraoCheckin,
  dentroDaJanelaLembrete,
  diaAnterior,
  diaSemanaDeData,
  mensagemLembreteCheckin,
} from '../src/utils/lembreteCheckin.js'

const MAX_TOKENS_VARRIDOS = 500
const MAX_USUARIOS = 200

function segredoValido(req) {
  const esperado = process.env.LEMBRETES_SECRET || ''
  const recebido = String(req.headers?.['x-lembretes-secret'] || '')
  if (!esperado || !recebido) return false
  const a = Buffer.from(esperado)
  const b = Buffer.from(recebido)
  return a.length === b.length && timingSafeEqual(a, b)
}

// Instante de referência: agora em São Paulo, ou o simulado no teste.
function instanteReferencia(req) {
  const simulado = String(req.query?.simular || '')
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(simulado)
  if (m) {
    const minutos = Number(m[2]) * 60 + Number(m[3])
    if (minutos < 24 * 60) return { data: m[1], minutos }
  }
  return agoraSaoPaulo()
}

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ ok: false })
  }
  if (!segredoValido(req)) return res.status(401).json({ ok: false })

  const seco = String(req.query?.seco || '') === '1'
  const { data: hoje, minutos: minutosAgora } = instanteReferencia(req)
  const diaSemanaHoje = diaSemanaDeData(hoje)
  const ontem = diaAnterior(hoje)

  const contagem = {
    avaliados: 0,
    elegiveis: 0,
    enviados: 0,
    tokensInvalidosRemovidos: 0,
    truncado: false,
  }

  try {
    const db = getDb()

    // Tokens agrupados por usuário (subcoleção privada users/{uid}/fcmTokens).
    const tokensSnap = await db
      .collectionGroup('fcmTokens')
      .limit(MAX_TOKENS_VARRIDOS)
      .get()
    if (tokensSnap.size >= MAX_TOKENS_VARRIDOS) contagem.truncado = true
    const tokensPorUid = new Map()
    for (const doc of tokensSnap.docs) {
      const uid = doc.ref.parent.parent?.id
      const token = doc.data()?.token
      if (!uid || typeof token !== 'string' || !token) continue
      if (!tokensPorUid.has(uid)) tokensPorUid.set(uid, [])
      tokensPorUid.get(uid).push(token)
    }

    const uids = [...tokensPorUid.keys()].slice(0, MAX_USUARIOS)
    if (tokensPorUid.size > MAX_USUARIOS) contagem.truncado = true

    for (const uid of uids) {
      contagem.avaliados += 1
      const [perfilSnap, privadoSnap] = await Promise.all([
        db.doc(`users/${uid}`).get(),
        db.doc(`users/${uid}/privado/dados`).get(),
      ])
      if (!perfilSnap.exists) continue
      const perfil = perfilSnap.data()
      const privado = privadoSnap.exists ? privadoSnap.data() : {}

      if (privado.lembreteCheckinAtivo === false) continue
      if (perfil.dataUltimoCheckin === hoje) continue
      if (privado.lembreteCheckinUltimoEnvio === hoje) continue

      const padrao = calcularPadraoCheckin(privado.historicoHorasCheckin)
      if (!padrao) continue
      if (!padrao.diasTipicos.includes(diaSemanaHoje)) continue
      if (!dentroDaJanelaLembrete(padrao, minutosAgora)) continue

      contagem.elegiveis += 1
      if (seco) continue

      // Reivindica o envio de hoje em transação ANTES de enviar:
      // chamadas simultâneas do agendamento não duplicam o aviso.
      const privadoRef = db.doc(`users/${uid}/privado/dados`)
      const reivindicado = await db.runTransaction(async (txn) => {
        const snap = await txn.get(privadoRef)
        const atual = snap.exists ? snap.data() : {}
        if (atual.lembreteCheckinUltimoEnvio === hoje) return false
        txn.set(privadoRef, { lembreteCheckinUltimoEnvio: hoje }, { merge: true })
        return true
      })
      if (!reivindicado) continue

      const streakVivo = perfil.dataUltimoCheckin === ontem
      const { titulo, corpo } = mensagemLembreteCheckin(perfil.streak, streakVivo)
      const tokens = tokensPorUid.get(uid)
      // Mensagem só de dados: o service worker exibe a notificação
      // (payload `notification` duplicaria a exibição no navegador).
      const resultado = await getMessaging(getAdmin()).sendEachForMulticast({
        tokens,
        data: { titulo, corpo, rota: 'home', url: '/inicio' },
        webpush: { fcmOptions: { link: `${APP_URL}/inicio` } },
      })

      if (resultado.successCount > 0) contagem.enviados += 1
      // Limpa tokens mortos para a varredura não crescer à toa.
      const remocoes = []
      resultado.responses.forEach((resposta, i) => {
        const codigo = resposta.error?.code || ''
        if (
          codigo === 'messaging/registration-token-not-registered' ||
          codigo === 'messaging/invalid-registration-token' ||
          codigo === 'messaging/invalid-argument'
        ) {
          remocoes.push(
            db.doc(`users/${uid}/fcmTokens/${tokens[i]}`).delete().catch(() => {})
          )
        }
      })
      if (remocoes.length > 0) {
        await Promise.all(remocoes)
        contagem.tokensInvalidosRemovidos += remocoes.length
      }
    }

    console.log(
      `[lembretes-checkin] seco=${seco} avaliados=${contagem.avaliados} ` +
        `elegiveis=${contagem.elegiveis} enviados=${contagem.enviados} ` +
        `tokensRemovidos=${contagem.tokensInvalidosRemovidos} truncado=${contagem.truncado}`
    )
    return res.status(200).json({ ok: true, seco, ...contagem })
  } catch (err) {
    console.error('Erro em lembretes-checkin:', err?.message || err)
    return res.status(500).json({ ok: false })
  }
}
