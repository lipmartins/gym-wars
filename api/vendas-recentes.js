// GET /api/vendas-recentes?desde=<ISO>
// Lista compras de moedas aprovadas depois de `desde`, para o vigia de
// vendas avisar o dono no WhatsApp (pedido do Filipe, 11 dez 2026).
//
// Segurança: exige o header `x-alertas-secret` igual à variável
// ALERTAS_VENDA_SECRET (comparação em tempo constante). Sem a variável
// configurada, rejeita tudo (fail closed). Devolve só nickname, moedas,
// pacote, preço e data — nenhum e-mail ou dado pessoal do comprador.
import { timingSafeEqual } from 'node:crypto'
import { PACOTES_MOEDAS, getDb } from './_lib.js'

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

  try {
    const db = getDb()
    // Sem índice composto: busca as aprovadas e filtra/ordena aqui
    // (volume baixo; evita depender de índice criado no console).
    const snap = await db
      .collection('compras')
      .where('status', '==', 'aprovado')
      .limit(200)
      .get()
    // aprovadoEm é gravado pelo webhook; compra creditada manualmente
    // pode não tê-lo — aí vale o criadoEm como data da venda.
    const dataVenda = (doc) => String(doc.data().aprovadoEm || doc.data().criadoEm || '')
    const docs = snap.docs
      .filter((doc) => dataVenda(doc) > desde)
      .sort((a, b) => dataVenda(a).localeCompare(dataVenda(b)))
      .slice(0, 50)

    const vendas = []
    for (const doc of docs) {
      const compra = doc.data()
      let nickname = 'um usuário'
      try {
        const comprador = await db.doc(`users/${compra.uid}`).get()
        if (comprador.exists) nickname = comprador.data().nickname || nickname
      } catch {}
      const pacote = PACOTES_MOEDAS[compra.pacoteId]
      vendas.push({
        id: doc.id,
        nickname,
        moedas: Number(compra.moedas) || pacote?.moedas || null,
        pacoteId: compra.pacoteId || null,
        preco: pacote?.preco ?? null,
        aprovadoEm: compra.aprovadoEm || compra.criadoEm || null,
      })
    }
    return res.status(200).json({ ok: true, vendas })
  } catch (err) {
    console.error('Erro em vendas-recentes:', err?.message || err)
    return res.status(500).json({ ok: false })
  }
}
