// GET /api/vendas-recentes?desde=<ISO>[&desdeId=<id>][&limite=<n>]
// Lista compras de moedas aprovadas depois de `desde`, para o vigia de
// vendas avisar o dono no WhatsApp (pedido do Filipe, 11 dez 2026).
//
// (33) Paginação por cursor: a consulta ordena por aprovadoEm (com o
// id do documento como desempate) e começa depois de `desde`, então
// funciona com qualquer volume de vendas — a versão anterior lia no
// máximo 200 aprovadas SEM ordem (subconjunto arbitrário) e, passando
// de 200 vendas no total, vendas novas podiam nunca aparecer.
// Contrato do vigia preservado: mesma rota, mesmo parâmetro `desde` e
// mesma resposta { ok, vendas: [...] } com até 50 vendas por chamada.
// Campos ADITIVOS na resposta (quem não conhece, ignora):
//   - temMais: true se há mais vendas depois das devolvidas;
//   - proximoDesde / proximoDesdeId: cursor da última venda devolvida,
//     para a próxima chamada continuar de onde parou sem perder nem
//     repetir venda (inclusive duas com o mesmo aprovadoEm).
// Parâmetros opcionais novos: desdeId (desempate do cursor) e limite
// (1–200, padrão 50).
//
// Sem índice composto de propósito: `where(status) + orderBy(aprovadoEm)`
// exigiria índice composto criado à mão no console (não há
// firestore.indexes.json no repo) e a consulta falharia em produção
// até ele existir. orderBy(aprovadoEm) sozinho usa o índice simples
// automático; documentos sem aprovadoEm (pendentes, divergentes) ficam
// fora da consulta, e o status é conferido em código — na prática só
// aprovadas/estornadas têm aprovadoEm. Compra creditada manualmente
// sem aprovadoEm não aparece aqui (o webhook sempre grava o campo).
//
// Segurança: exige o header `x-alertas-secret` igual à variável
// ALERTAS_VENDA_SECRET (comparação em tempo constante). Sem a variável
// configurada, rejeita tudo (fail closed). Devolve só nickname, moedas,
// pacote, preço e data — nenhum e-mail ou dado pessoal do comprador.
import { timingSafeEqual } from 'node:crypto'
import { FieldPath } from 'firebase-admin/firestore'
import { getDb, obterPacote } from './_lib.js'

const LIMITE_PADRAO = 50
const LIMITE_MAXIMO = 200
// Tamanho de cada página lida do Firestore e teto de documentos
// varridos por chamada (protege contra varredura infinita se houver
// muitas estornadas seguidas; o cursor devolvido permite continuar).
const PAGINA = 100
const MAX_VARRIDOS = 1000

function segredoValido(req) {
  const esperado = process.env.ALERTAS_VENDA_SECRET || ''
  const recebido = String(req.headers?.['x-alertas-secret'] || '')
  if (!esperado || !recebido) return false
  const a = Buffer.from(esperado)
  const b = Buffer.from(recebido)
  return a.length === b.length && timingSafeEqual(a, b)
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false })
  if (!segredoValido(req)) return res.status(401).json({ ok: false })

  const desde = String(req.query?.desde || '')
  if (!desde || Number.isNaN(Date.parse(desde))) {
    return res.status(400).json({ ok: false, erro: 'desde inválido' })
  }
  const desdeId = req.query?.desdeId ? String(req.query.desdeId) : null
  const limitePedido = Number(req.query?.limite)
  const limite =
    Number.isInteger(limitePedido) && limitePedido >= 1
      ? Math.min(limitePedido, LIMITE_MAXIMO)
      : LIMITE_PADRAO

  try {
    const db = getDb()
    // (33) Cursor: aprovadoEm > desde (mesma semântica de antes), com
    // desempate por id quando o vigia manda desdeId. As páginas
    // seguintes usam o snapshot do último documento lido como cursor,
    // então nenhuma venda é pulada ou repetida entre páginas.
    const docs = []
    let varridos = 0
    // esgotou = uma página veio incompleta/vazia: não há mais
    // documentos depois do cursor. Se paramos por limite ou pelo teto
    // de varredura, pode haver mais (temMais) e o vigia continua pelo
    // cursor devolvido — na pior hipótese a próxima chamada vem vazia.
    let esgotou = false
    let cursorSnap = null
    while (docs.length <= limite && varridos < MAX_VARRIDOS) {
      let consulta = db
        .collection('compras')
        .orderBy('aprovadoEm', 'asc')
        .orderBy(FieldPath.documentId(), 'asc')
      consulta = cursorSnap
        ? consulta.startAfter(cursorSnap)
        : desdeId
          ? consulta.startAfter(desde, desdeId)
          : consulta.startAfter(desde)
      const snap = await consulta.limit(PAGINA).get()
      if (snap.empty) {
        esgotou = true
        break
      }
      varridos += snap.size
      cursorSnap = snap.docs[snap.size - 1]
      for (const doc of snap.docs) {
        if (doc.data().status === 'aprovado') docs.push(doc)
      }
      if (snap.size < PAGINA) esgotou = true
    }
    const temMais = docs.length > limite || !esgotou
    const pagina = docs.slice(0, limite)
    // Cursor de continuação: se sobrou venda aprovada além do limite,
    // o cursor é a última venda DEVOLVIDA (senão a próxima chamada
    // pularia as que ficaram). Se devolvemos todas as encontradas, o
    // cursor avança até o último documento varrido — assim uma fila
    // longa de estornadas não é revarrida para sempre.
    const ultimoVarrido = cursorSnap
      ? { aprovadoEm: cursorSnap.data().aprovadoEm || desde, id: cursorSnap.id }
      : null

    const vendas = await Promise.all(
      pagina.map(async (doc) => {
        const compra = doc.data()
        let nickname = 'um usuário'
        try {
          const comprador = await db.doc(`users/${compra.uid}`).get()
          if (comprador.exists) nickname = comprador.data().nickname || nickname
        } catch {}
        // (32) obterPacote: pacoteId gravado não resolve para
        // __proto__/constructor nem para fora do catálogo.
        const pacote = obterPacote(compra.pacoteId)
        return {
          id: doc.id,
          nickname,
          moedas: Number(compra.moedas) || pacote?.moedas || null,
          pacoteId: compra.pacoteId || null,
          preco: pacote?.preco ?? null,
          aprovadoEm: compra.aprovadoEm || compra.criadoEm || null,
        }
      })
    )

    const ultima = vendas[vendas.length - 1]
    const cursor =
      docs.length > limite
        ? { aprovadoEm: ultima.aprovadoEm, id: ultima.id }
        : ultimoVarrido || { aprovadoEm: desde, id: desdeId }
    return res.status(200).json({
      ok: true,
      vendas,
      temMais,
      proximoDesde: cursor.aprovadoEm,
      proximoDesdeId: cursor.id,
    })
  } catch (err) {
    console.error('Erro em vendas-recentes:', err?.message || err)
    return res.status(500).json({ ok: false })
  }
}
