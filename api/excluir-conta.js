// POST /api/excluir-conta
// Exclusão completa dos dados da conta (LGPD), executada no servidor
// com o Firebase Admin — o cliente sozinho não consegue apagar tudo:
// as regras negam apagar o próprio perfil, duelos, chats e dados que
// vivem em documentos de outros usuários (lista de amigos, placar
// semanal, ranking mensal). Aqui, com o ID Token validado e
// reautenticação recente (auth_time), apagamos/anonimizamos tudo que
// referencia o uid. A conta no Firebase Auth é apagada pelo cliente
// logo depois (deleteUser), ainda com a sessão reautenticada; se essa
// etapa falhar, repetir o fluxo é seguro — esta exclusão é idempotente.
//
// O que sai:
//  - users/{uid} inteiro (subcoleções: privado, evolucao, recordes,
//    notificacoes, fcmTokens), resumos/{uid} e o legado usuarios/{uid};
//  - postagens do feed e curtidas/comentários (próprios e nas próprias
//    postagens), solicitações de amizade (enviadas e recebidas),
//    convites de clã (enviados e recebidos), duelos (os dois lados);
//  - chats privados inteiros dos quais a pessoa participa (inclusive
//    as mensagens do outro lado — a conversa deixa de existir);
//  - clãs: sai de todos; clã só dela é apagado com as mensagens;
//    clã dela com outros membros passa a liderança ao membro mais
//    antigo da lista e as mensagens dela no clã são apagadas;
//  - referências em documentos alheios: lista de amigos, indicadoPor,
//    convitesResgatados, notificações criadas por ela, entrada no
//    placar semanal (desafios_semanais) e no ranking mensal;
//  - rateLimits do uid e resgates de convite (os dois lados).
// O que fica anonimizado (obrigação legal/contábil): registros de
// compra de moedas, sem uid nem qualquer identificador — o documento
// é recriado com id aleatório só com pacote, valor, status e datas.
// Resíduo fora do nosso alcance: registros do Mercado Pago e backups
// já gerados (ver Política de Privacidade).
import { randomUUID } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { getDb, validarIdToken } from './_lib.js'

// Reautenticação precisa ser recente: sem isso, um token roubado de
// uma sessão antiga apagaria a conta. 10 minutos é folgado para o
// fluxo (confirmar → reautenticar → excluir) e curto para abuso.
const MAX_IDADE_REAUTENTICACAO_S = 10 * 60

async function apagarRefs(db, refs) {
  for (let i = 0; i < refs.length; i += 400) {
    const lote = db.batch()
    refs.slice(i, i + 400).forEach((ref) => lote.delete(ref))
    await lote.commit()
  }
}

// Apaga todos os documentos de uma consulta, em lotes, até esvaziar.
async function apagarConsulta(db, consulta) {
  let total = 0
  for (;;) {
    const snap = await consulta.limit(400).get()
    if (snap.empty) return total
    await apagarRefs(db, snap.docs.map((d) => d.ref))
    total += snap.size
    if (snap.size < 400) return total
  }
}

// Apaga um documento e todas as subcoleções dele, recursivamente.
async function apagarDocumentoRecursivo(db, ref) {
  const subcolecoes = await ref.listCollections()
  for (const sub of subcolecoes) {
    for (;;) {
      const snap = await sub.limit(200).get()
      if (snap.empty) break
      for (const docSnap of snap.docs) {
        await apagarDocumentoRecursivo(db, docSnap.ref)
      }
      if (snap.size < 200) break
    }
  }
  await ref.delete()
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ erro: 'Método não permitido.' })
  }
  let uid
  try {
    const payload = await validarIdToken(req, { retornarPayload: true })
    uid = payload.sub
    const authTime = Number(payload.auth_time) || 0
    if (!authTime || Date.now() / 1000 - authTime > MAX_IDADE_REAUTENTICACAO_S) {
      const err = new Error('Confirme sua identidade novamente para excluir a conta.')
      err.status = 403
      err.codigo = 'reautenticacao_necessaria'
      throw err
    }
  } catch (e) {
    return res.status(e?.status || 401).json({ erro: e?.message || 'Sessão inválida.', codigo: e?.codigo || null })
  }

  const db = getDb()
  const resumo = {}
  try {
    // 1) Referências em documentos de outros usuários.
    const amigosSnap = await db.collection('users').where('amigos', 'array-contains', uid).get()
    for (const docSnap of amigosSnap.docs) {
      if (docSnap.id !== uid) {
        await docSnap.ref.update({ amigos: FieldValue.arrayRemove(uid) })
      }
    }
    resumo.amizadesRemovidas = amigosSnap.docs.filter((d) => d.id !== uid).length

    const indicadosSnap = await db.collection('users').where('indicadoPor', '==', uid).get()
    for (const docSnap of indicadosSnap.docs) {
      await docSnap.ref.update({ indicadoPor: FieldValue.delete() })
    }
    const resgatadosSnap = await db.collection('users').where('convitesResgatados', 'array-contains', uid).get()
    for (const docSnap of resgatadosSnap.docs) {
      if (docSnap.id === uid) continue
      const dados = docSnap.data() || {}
      const ajuste = { convitesResgatados: FieldValue.arrayRemove(uid) }
      if (dados.ultimoConviteResgatado === uid) ajuste.ultimoConviteResgatado = FieldValue.delete()
      await docSnap.ref.update(ajuste)
    }
    resumo.notificacoesAlheias = await apagarConsulta(
      db,
      db.collectionGroup('notificacoes').where('deUid', '==', uid)
    )

    // 2) Clãs: sair de todos; transferir liderança ou apagar o clã.
    const clasSnap = await db.collection('grupos').where('membros', 'array-contains', uid).get()
    resumo.clas = 0
    for (const claSnap of clasSnap.docs) {
      const cla = claSnap.data() || {}
      const membros = Array.isArray(cla.membros) ? cla.membros : []
      const outros = membros.filter((m) => m !== uid)
      if (outros.length === 0) {
        await apagarDocumentoRecursivo(db, claSnap.ref)
        await apagarConsulta(db, db.collection('convites_cla').where('grupoId', '==', claSnap.id))
      } else {
        // Mensagens dela no clã somem; o clã dos outros continua.
        await apagarConsulta(db, claSnap.ref.collection('mensagens').where('senderId', '==', uid))
        const ajuste = { membros: outros }
        if (cla.criadorUid === uid) ajuste.criadorUid = outros[0]
        await claSnap.ref.update(ajuste)
      }
      resumo.clas += 1
    }

    // 3) Chats privados inteiros (a conversa deixa de existir).
    const chatsSnap = await db.collection('chats_privados').where('participantes', 'array-contains', uid).get()
    for (const chatSnap of chatsSnap.docs) {
      await apagarDocumentoRecursivo(db, chatSnap.ref)
    }
    resumo.chatsPrivados = chatsSnap.size

    // 4) Coleções próprias e vínculos dos dois lados.
    resumo.postagensFeed = await apagarConsulta(db, db.collection('feed_posts').where('autorUid', '==', uid))
    resumo.acoesFeed = await apagarConsulta(db, db.collection('feed_acoes').where('deUid', '==', uid))
    resumo.acoesNasPostagens = await apagarConsulta(db, db.collection('feed_acoes').where('alvoUid', '==', uid))
    resumo.solicitacoesEnviadas = await apagarConsulta(db, db.collection('solicitacoes_amizade').where('deUid', '==', uid))
    resumo.solicitacoesRecebidas = await apagarConsulta(db, db.collection('solicitacoes_amizade').where('paraUid', '==', uid))
    resumo.convitesClaRecebidos = await apagarConsulta(db, db.collection('convites_cla').where('convidadoUid', '==', uid))
    resumo.convitesClaEnviados = await apagarConsulta(db, db.collection('convites_cla').where('convidadoPor', '==', uid))
    resumo.duelosDesafiador = await apagarConsulta(db, db.collection('duelos').where('desafiadorUid', '==', uid))
    resumo.duelosDesafiado = await apagarConsulta(db, db.collection('duelos').where('desafiadoUid', '==', uid))
    resumo.resgatesIndicador = await apagarConsulta(db, db.collection('resgates_convite').where('refUid', '==', uid))
    resumo.resgatesIndicado = await apagarConsulta(db, db.collection('resgates_convite').where('indicadoUid', '==', uid))

    // 5) Placar semanal e ranking mensal: tirar a entrada dela.
    const semanasSnap = await db.collection('desafios_semanais').get()
    for (const semanaSnap of semanasSnap.docs) {
      const participantes = semanaSnap.data()?.participantes
      if (participantes && Object.hasOwn(participantes, uid)) {
        await semanaSnap.ref.update({ [`participantes.${uid}`]: FieldValue.delete() })
      }
    }
    const rankingsSnap = await db.collection('rankings_mensais').get()
    for (const rankingSnap of rankingsSnap.docs) {
      const top = rankingSnap.data()?.top
      if (Array.isArray(top) && top.some((e) => e?.uid === uid)) {
        await rankingSnap.ref.update({ top: top.filter((e) => e?.uid !== uid) })
      }
    }

    // 6) Compras: anonimizar (registro contábil sem identificador).
    const comprasSnap = await db.collection('compras').where('uid', '==', uid).get()
    for (const compraSnap of comprasSnap.docs) {
      const c = compraSnap.data() || {}
      await db.doc(`compras/compra_excluida_${randomUUID()}`).set({
        pacoteId: c.pacoteId ?? null,
        moedas: c.moedas ?? null,
        preco: c.preco ?? null,
        status: c.status ?? null,
        preferenceId: c.preferenceId ?? null,
        criadoEm: c.criadoEm ?? null,
        contaExcluidaEm: new Date().toISOString(),
      })
      await compraSnap.ref.delete()
    }
    resumo.comprasAnonimizadas = comprasSnap.size

    // 7) Rate limits e, por último, o perfil inteiro.
    await apagarRefs(db, [
      db.doc(`rateLimits/gemini_${uid}`),
      db.doc(`rateLimits/criar-pagamento-moedas_${uid}`),
    ])
    await apagarDocumentoRecursivo(db, db.doc(`users/${uid}`))
    await apagarRefs(db, [db.doc(`resumos/${uid}`), db.doc(`usuarios/${uid}`)])

    return res.status(200).json({ ok: true, resumo })
  } catch (e) {
    // Sem detalhe interno para o cliente; o log do servidor guarda a
    // causa. A exclusão é idempotente: repetir o fluxo continua de
    // onde parou.
    console.error('excluir-conta falhou para uid', uid, e)
    return res.status(500).json({ erro: 'Não foi possível concluir a exclusão agora. Tente novamente.' })
  }
}
