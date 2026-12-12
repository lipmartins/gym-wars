import React, { useEffect, useState } from 'react'
import { useToast } from '../context/ToastContext'
import { nomeExibicao } from '../utils/firestoreHelpers'
import { corNickname } from '../utils/loja'
import {
  buscarAcoesCheckin,
  comentarCheckin,
  curtirCheckin,
  descurtirCheckin,
  tempoDesdeCheckin,
} from '../utils/feed'

// Feed dos amigos — aba Feed da tela Amigos (antes era uma seção
// compacta no topo da aba Amigos; ganhou aba própria em 11 dez 2026).
//
// Dados derivados SÓ dos documentos públicos dos amigos (o `amigos` já
// carregado por AmigosScreen): cada amigo contribui com no máximo o
// check-in mais recente (foto + data). Nada de e-mail, peso ou fotos de
// evolução — esses campos nem são lidos aqui.
const POR_PAGINA = 10

export default function FeedAmigos({ amigos = [], meuUid, meuNickname, onNavigate, onConvidar, onVerAmigos }) {
  const toast = useToast()
  const [visiveis, setVisiveis] = useState(POR_PAGINA)
  // Ações por check-in: chave `${uid}_${data}` -> { curtidas, comentarios }
  const [acoesPorCheckin, setAcoesPorCheckin] = useState({})
  const [textoComentario, setTextoComentario] = useState({})
  const [enviandoComentario, setEnviandoComentario] = useState({})

  // Um check-in por amigo: só quem tem data de último check-in.
  // A foto aparece quando o check-in tem foto; sem foto, o card mostra
  // só o amigo e a data — o check-in nunca some por falta de foto.
  // Ordenado por data desc (o mais recente primeiro).
  const entradas = amigos
    .filter((a) => a && a.dataUltimoCheckin)
    .map((a) => ({ amigo: a, data: a.dataUltimoCheckin }))
    .sort((x, y) => String(y.data).localeCompare(String(x.data)))

  const entradasVisiveis = entradas.slice(0, visiveis)
  const apelidoPorUid = {}
  amigos.forEach((a) => {
    if (a?.id) apelidoPorUid[a.id] = nomeExibicao(a)
  })
  if (meuUid) apelidoPorUid[meuUid] = meuNickname || 'Você'

  // Carrega curtidas/comentários dos cards visíveis (1 consulta por card,
  // limit 50 — teto das regras de feed_acoes).
  useEffect(() => {
    let cancelado = false
    async function carregar() {
      const chaves = entradasVisiveis.map(({ amigo, data }) => `${amigo.id}_${data}`)
      const faltando = chaves.filter((c) => !(c in acoesPorCheckin))
      if (faltando.length === 0) return
      const resultados = await Promise.all(
        entradasVisiveis
          .filter(({ amigo, data }) => faltando.includes(`${amigo.id}_${data}`))
          .map(async ({ amigo, data }) => ({
            chave: `${amigo.id}_${data}`,
            acoes: await buscarAcoesCheckin(amigo.id, data),
          }))
      )
      if (cancelado) return
      setAcoesPorCheckin((atuais) => {
        const copia = { ...atuais }
        resultados.forEach(({ chave, acoes }) => { copia[chave] = acoes })
        return copia
      })
    }
    carregar()
    return () => { cancelado = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(entradasVisiveis.map((e) => `${e.amigo.id}_${e.data}`))])

  const recarregarAcoes = async (alvoUid, data) => {
    const acoes = await buscarAcoesCheckin(alvoUid, data)
    setAcoesPorCheckin((atuais) => ({ ...atuais, [`${alvoUid}_${data}`]: acoes }))
  }

  const handleCurtir = async (amigo, data) => {
    if (!meuUid) return
    const chave = `${amigo.id}_${data}`
    const atuais = acoesPorCheckin[chave] || { curtidas: [], comentarios: [] }
    const jaCurtiu = atuais.curtidas.some((c) => c.deUid === meuUid)
    // Otimista: atualiza na hora; se falhar, recarrega do servidor.
    setAcoesPorCheckin((prev) => ({
      ...prev,
      [chave]: {
        curtidas: jaCurtiu
          ? atuais.curtidas.filter((c) => c.deUid !== meuUid)
          : [...atuais.curtidas, { deUid: meuUid, tipo: 'curtida' }],
        comentarios: atuais.comentarios,
      },
    }))
    const res = jaCurtiu
      ? await descurtirCheckin({ alvoUid: amigo.id, data, deUid: meuUid })
      : await curtirCheckin({ alvoUid: amigo.id, data, deUid: meuUid })
    if (!res.sucesso) {
      toast.showToast(res.erro || 'Não foi possível curtir.', 'error')
      recarregarAcoes(amigo.id, data)
    }
  }

  const handleComentar = async (amigo, data) => {
    if (!meuUid) return
    const chave = `${amigo.id}_${data}`
    const texto = (textoComentario[chave] || '').trim()
    if (!texto) return
    setEnviandoComentario((prev) => ({ ...prev, [chave]: true }))
    const res = await comentarCheckin({ alvoUid: amigo.id, data, deUid: meuUid, texto })
    setEnviandoComentario((prev) => ({ ...prev, [chave]: false }))
    if (!res.sucesso) {
      toast.showToast(res.erro || 'Não foi possível comentar.', 'error')
      return
    }
    setTextoComentario((prev) => ({ ...prev, [chave]: '' }))
    recarregarAcoes(amigo.id, data)
  }

  // Sem check-ins de amigos ainda: estado vazio amigável (a aba Feed é
  // a primeira da tela, não pode abrir em branco) — enche sozinho
  // quando um amigo fizer check-in.
  if (entradas.length === 0) {
    return (
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-white text-xs flex items-center gap-2">
          <i className="fa-solid fa-heart text-brand"></i> Atividade dos amigos
        </h3>
        <p className="text-[11px] text-gray-500">
          {amigos.length === 0
            ? 'Você ainda não tem amigos por aqui. Convide alguém para treinar junto — quando fizerem check-in, aparece neste feed.'
            : 'Nenhum amigo fez check-in ainda — quando treinarem, aparece aqui. Que tal chamar a galera para treinar hoje?'}
        </p>
        <div className="flex gap-2">
          {onConvidar && (
            <button
              type="button"
              onClick={onConvidar}
              className="flex-1 bg-brand text-black font-bold p-2.5 rounded-lg text-xs flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
            >
              <i className="fa-solid fa-user-plus"></i> Convidar amigos
            </button>
          )}
          {onVerAmigos && (
            <button
              type="button"
              onClick={onVerAmigos}
              className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 font-bold p-2.5 rounded-lg text-xs flex items-center justify-center gap-2 hover:border-brand transition-colors"
            >
              <i className="fa-solid fa-user-group"></i> Ver amigos
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
      <h3 className="font-bold text-white text-xs flex items-center gap-2">
        <i className="fa-solid fa-heart text-brand"></i> Atividade dos amigos
      </h3>
      <div className="space-y-3">
        {entradasVisiveis.map(({ amigo, data }) => {
          const chave = `${amigo.id}_${data}`
          const acoes = acoesPorCheckin[chave] || { curtidas: [], comentarios: [] }
          const jaCurtiu = acoes.curtidas.some((c) => c.deUid === meuUid)
          const corNick = corNickname(amigo)
          return (
            <article key={chave} className="bg-gray-900/50 rounded-xl border border-gray-800 overflow-hidden">
              <div
                onClick={() => onNavigate && onNavigate('perfil-publico', { id: amigo.id, origem: 'amigos' })}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' && onNavigate) onNavigate('perfil-publico', { id: amigo.id, origem: 'amigos' }) }}
                title="Ver perfil"
                className="flex items-center gap-2 px-3 pt-3 pb-2 cursor-pointer hover:opacity-80 transition-opacity"
              >
                <div className="w-8 h-8 shrink-0 bg-gray-800 rounded-full flex items-center justify-center font-bold text-brand text-xs border border-gray-700">
                  {nomeExibicao(amigo)[0].toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold truncate" style={corNick ? { color: corNick } : { color: '#fff' }}>
                    @{nomeExibicao(amigo)}
                  </p>
                  <p className="text-[10px] text-gray-500">
                    treinou {tempoDesdeCheckin(data)}
                    {data ? ` • ${new Date(`${data}T12:00:00`).toLocaleDateString('pt-BR')}` : ''}
                  </p>
                </div>
              </div>
              {amigo.photoCheckinURL ? (
                <img
                  src={amigo.photoCheckinURL}
                  alt={`Check-in de @${nomeExibicao(amigo)}`}
                  className="w-full object-cover max-h-64"
                  loading="lazy" decoding="async"
                />
              ) : null}
              <div className="px-3 py-2 space-y-2">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleCurtir(amigo, data)}
                    aria-label={jaCurtiu ? 'Descurtir check-in' : 'Curtir check-in'}
                    className={`flex items-center gap-1.5 text-xs font-bold ${jaCurtiu ? 'text-red-400' : 'text-gray-400 hover:text-red-400'}`}
                  >
                    <i className={`fa-${jaCurtiu ? 'solid' : 'regular'} fa-heart`}></i>
                    {acoes.curtidas.length > 0 ? acoes.curtidas.length : 'Curtir'}
                  </button>
                  <span className="text-xs text-gray-500 flex items-center gap-1.5">
                    <i className="fa-regular fa-comment"></i>
                    {acoes.comentarios.length > 0 ? `${acoes.comentarios.length} comentário${acoes.comentarios.length === 1 ? '' : 's'}` : 'Comentar'}
                  </span>
                </div>
                {acoes.comentarios.length > 0 && (
                  <div className="space-y-1">
                    {acoes.comentarios.map((c) => (
                      <p key={c.id} className="text-xs text-gray-300 leading-snug">
                        <span className="font-bold text-white">@{apelidoPorUid[c.deUid] || 'atleta'}</span>{' '}
                        {c.texto}
                      </p>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={textoComentario[chave] || ''}
                    onChange={(e) => setTextoComentario((prev) => ({ ...prev, [chave]: e.target.value }))}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleComentar(amigo, data) }}
                    placeholder="Escreva um comentário..."
                    maxLength={200}
                    className="flex-1 min-w-0 bg-gray-900 border border-gray-700 px-3 py-2 rounded-lg text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand"
                  />
                  <button
                    type="button"
                    onClick={() => handleComentar(amigo, data)}
                    disabled={!((textoComentario[chave] || '').trim()) || enviandoComentario[chave]}
                    className="bg-brand text-black font-bold px-3 py-2 rounded-lg text-xs hover:opacity-90 disabled:opacity-50 shrink-0"
                  >
                    {enviandoComentario[chave] ? '...' : 'Enviar'}
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
      {entradas.length > visiveis && (
        <button
          type="button"
          onClick={() => setVisiveis((v) => v + POR_PAGINA)}
          className="w-full text-center text-xs text-brand font-bold hover:underline py-1"
        >
          Carregar mais ({entradas.length - visiveis} restantes)
        </button>
      )}
    </div>
  )
}
