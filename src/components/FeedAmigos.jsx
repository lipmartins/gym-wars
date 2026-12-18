import React, { useEffect, useState } from 'react'
import { useToast } from '../context/ToastContext'
import { nomeExibicao } from '../utils/firestoreHelpers'
import { corNickname } from '../utils/loja'
import {
  buscarAcoesCheckin,
  buscarPostsSemana,
  comentarCheckin,
  curtirCheckin,
  descurtirCheckin,
  idPostCheckin,
  ouvirAcoesCheckin,
  publicarPostCheckin,
  semanaAtualId,
  semanaIdDeData,
  tempoDesdeCheckin,
} from '../utils/feed'
import { Heart, MessageCircle, UserPlus, Users } from 'lucide-react'

// Feed semanal dos amigos — aba Feed da tela Amigos.
//
// Cada check-in vira uma postagem própria em `feed_posts`, acumulando
// de segunda a domingo; na virada de domingo à meia-noite a semana
// muda e o feed nasce limpo pelo filtro de semanaId (sem job de
// limpeza). Mostra as postagens da semana dos amigos + as próprias.
// Curtidas/comentários continuam em `feed_acoes`, chaveados por
// autor+data — a mesma chave da postagem, sem migração.
const POR_PAGINA = 20

export default function FeedAmigos({ amigos = [], meuUid, meuNickname, meuDados, onNavigate, onConvidar, onVerAmigos }) {
  const toast = useToast()
  const [visiveis, setVisiveis] = useState(POR_PAGINA)
  const [posts, setPosts] = useState(null) // null = carregando
  // Ações por postagem: chave `${autorUid}_${data}` -> { curtidas, comentarios }
  const [acoesPorPost, setAcoesPorPost] = useState({})
  const [textoComentario, setTextoComentario] = useState({})
  const [enviandoComentario, setEnviandoComentario] = useState({})

  const semanaId = semanaAtualId()
  const amigoPorUid = {}
  amigos.forEach((a) => { if (a?.id) amigoPorUid[a.id] = a })
  const apelidoPorUid = {}
  amigos.forEach((a) => { if (a?.id) apelidoPorUid[a.id] = nomeExibicao(a) })
  if (meuUid) apelidoPorUid[meuUid] = meuNickname || 'Você'

  const autoresKey = JSON.stringify([meuUid, ...amigos.map((a) => a?.id)].filter(Boolean).sort())

  useEffect(() => {
    let cancelado = false
    async function carregar() {
      const autores = JSON.parse(autoresKey)
      let lista = await buscarPostsSemana(autores, semanaId)

      // Semeadura: quem fez check-in nesta semana antes do feed
      // semanal existir (ex.: o check-in de hoje) ganha a postagem
      // retroativamente a partir do próprio perfil — só a própria,
      // melhor esforço, id determinístico sem duplicar.
      const meuUltimo = meuDados?.dataUltimoCheckin
      if (
        meuUid && meuUltimo && meuDados?.photoCheckinURL
        && semanaIdDeData(meuUltimo) === semanaId
        && !lista.some((p) => p.id === idPostCheckin(meuUid, meuUltimo))
      ) {
        const res = await publicarPostCheckin({
          autorUid: meuUid,
          nickname: meuNickname || meuDados?.nickname || '',
          foto: meuDados.photoCheckinURL,
          data: meuUltimo,
        })
        if (res.sucesso) lista = await buscarPostsSemana(autores, semanaId)
      }

      if (!cancelado) setPosts(lista)
    }
    carregar()
    return () => { cancelado = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoresKey, semanaId])

  const postsVisiveis = (posts || []).slice(0, visiveis)

  // Curtidas/comentários em tempo real (17 dez 2026): escuta cada
  // postagem visível — comentário novo aparece na hora para quem
  // comentou e para os outros com o feed aberto, sem sair e voltar.
  // Comentários otimistas ainda enviando (id temp-) são preservados
  // na fusão até o servidor confirmar.
  const postsVisiveisKey = JSON.stringify(postsVisiveis.map((p) => p.id))
  useEffect(() => {
    const cancelamentos = postsVisiveis.map((post) =>
      ouvirAcoesCheckin(post.autorUid, post.data, (acoes) => {
        setAcoesPorPost((atuais) => {
          const anteriores = atuais[post.id]?.comentarios || []
          const pendentes = anteriores.filter(
            (c) => String(c.id).startsWith('temp-')
              && !acoes.comentarios.some((r) => r.deUid === c.deUid && r.texto === c.texto)
          )
          return {
            ...atuais,
            [post.id]: {
              curtidas: acoes.curtidas,
              comentarios: [...acoes.comentarios, ...pendentes],
            },
          }
        })
      })
    )
    return () => cancelamentos.forEach((cancelar) => cancelar())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postsVisiveisKey])

  const recarregarAcoes = async (post) => {
    const acoes = await buscarAcoesCheckin(post.autorUid, post.data)
    setAcoesPorPost((atuais) => ({ ...atuais, [post.id]: acoes }))
  }

  const handleCurtir = async (post) => {
    if (!meuUid || post.autorUid === meuUid) return
    const atuais = acoesPorPost[post.id] || { curtidas: [], comentarios: [] }
    const jaCurtiu = atuais.curtidas.some((c) => c.deUid === meuUid)
    // Otimista: atualiza na hora; se falhar, recarrega do servidor.
    setAcoesPorPost((prev) => ({
      ...prev,
      [post.id]: {
        curtidas: jaCurtiu
          ? atuais.curtidas.filter((c) => c.deUid !== meuUid)
          : [...atuais.curtidas, { deUid: meuUid, tipo: 'curtida' }],
        comentarios: atuais.comentarios,
      },
    }))
    const res = jaCurtiu
      ? await descurtirCheckin({ alvoUid: post.autorUid, data: post.data, deUid: meuUid })
      : await curtirCheckin({ alvoUid: post.autorUid, data: post.data, deUid: meuUid })
    if (!res.sucesso) {
      toast.showToast(res.erro || 'Não foi possível curtir.', 'error')
      recarregarAcoes(post)
    }
  }

  const handleComentar = async (post) => {
    if (!meuUid || post.autorUid === meuUid) return
    const texto = (textoComentario[post.id] || '').trim()
    if (!texto || enviandoComentario[post.id]) return
    // Otimista: o comentário aparece na hora, marcado como enviando;
    // a gravação vai em segundo plano. Se falhar, ele some, o texto
    // volta para o campo e um aviso aparece — nunca "enviado" falso.
    const idTemp = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    setEnviandoComentario((prev) => ({ ...prev, [post.id]: true }))
    setTextoComentario((prev) => ({ ...prev, [post.id]: '' }))
    setAcoesPorPost((prev) => {
      const atuais = prev[post.id] || { curtidas: [], comentarios: [] }
      return {
        ...prev,
        [post.id]: {
          curtidas: atuais.curtidas,
          comentarios: [...atuais.comentarios, {
            id: idTemp, deUid: meuUid, tipo: 'comentario', texto,
            criadoEm: new Date().toISOString(), pendente: true,
          }],
        },
      }
    })
    const res = await comentarCheckin({ alvoUid: post.autorUid, data: post.data, deUid: meuUid, texto })
    setEnviandoComentario((prev) => ({ ...prev, [post.id]: false }))
    if (!res.sucesso) {
      setAcoesPorPost((prev) => {
        const atuais = prev[post.id] || { curtidas: [], comentarios: [] }
        return {
          ...prev,
          [post.id]: {
            curtidas: atuais.curtidas,
            comentarios: atuais.comentarios.filter((c) => c.id !== idTemp),
          },
        }
      })
      setTextoComentario((prev) => ({ ...prev, [post.id]: texto }))
      toast.showToast(res.erro || 'Não foi possível comentar.', 'error')
      return
    }
    // Confirma o otimista com o id real (a escuta em tempo real
    // também traz o documento; a fusão evita duplicar).
    setAcoesPorPost((prev) => {
      const atuais = prev[post.id] || { curtidas: [], comentarios: [] }
      const jaChegou = atuais.comentarios.some((c) => c.id === res.id)
      return {
        ...prev,
        [post.id]: {
          curtidas: atuais.curtidas,
          comentarios: jaChegou
            ? atuais.comentarios.filter((c) => c.id !== idTemp)
            : atuais.comentarios.map((c) => (c.id === idTemp
              ? { ...c, id: res.id, criadoEm: res.criadoEm || c.criadoEm, pendente: false }
              : c)),
        },
      }
    })
  }

  if (posts === null) {
    return (
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800">
        <p className="text-xs text-gray-500 italic">Carregando feed da semana...</p>
      </div>
    )
  }

  // Semana sem postagens: segunda-feira o feed nasce limpo.
  if (posts.length === 0) {
    return (
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-white text-xs flex items-center gap-2">
          <Heart className="icone text-brand" fill="currentColor" aria-hidden="true" /> Feed da semana
        </h3>
        <p className="text-[11px] text-gray-500">
          {amigos.length === 0
            ? 'Você ainda não tem amigos por aqui. Convide alguém para treinar junto — os check-ins da semana aparecem neste feed.'
            : 'Semana nova! Faça o primeiro check-in 💪 — os treinos de segunda a domingo aparecem aqui e o feed renova domingo à meia-noite.'}
        </p>
        <div className="flex gap-2">
          {onConvidar && (
            <button
              type="button"
              onClick={onConvidar}
              className="flex-1 bg-brand text-black font-bold p-2.5 rounded-lg text-xs flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
            >
              <UserPlus className="icone" aria-hidden="true" /> Convidar amigos
            </button>
          )}
          {onVerAmigos && (
            <button
              type="button"
              onClick={onVerAmigos}
              className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 font-bold p-2.5 rounded-lg text-xs flex items-center justify-center gap-2 hover:border-brand transition-colors"
            >
              <Users className="icone" aria-hidden="true" /> Ver amigos
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
      <h3 className="font-bold text-white text-xs flex items-center gap-2">
        <Heart className="icone text-brand" fill="currentColor" aria-hidden="true" /> Feed da semana
      </h3>
      <div className="space-y-3">
        {postsVisiveis.map((post) => {
          const acoes = acoesPorPost[post.id] || { curtidas: [], comentarios: [] }
          const jaCurtiu = acoes.curtidas.some((c) => c.deUid === meuUid)
          const meu = post.autorUid === meuUid
          const amigo = amigoPorUid[post.autorUid]
          const apelido = meu ? (meuNickname || post.nickname || 'Você') : (amigo ? nomeExibicao(amigo) : (post.nickname || 'atleta'))
          const corNick = amigo ? corNickname(amigo) : null
          return (
            // content-visibility: o navegador pula a renderização dos
            // cards fora da tela (feed pode ter dezenas de postagens);
            // contain-intrinsic-size reserva a altura aproximada de um
            // card com foto para a rolagem não pular — depois da
            // primeira renderização o navegador lembra a altura real.
            <article key={post.id} className="bg-gray-900/50 rounded-xl border border-gray-800 overflow-hidden [content-visibility:auto] [contain-intrinsic-size:auto_420px]">
              <div
                onClick={() => !meu && onNavigate && onNavigate('perfil-publico', { id: post.autorUid, origem: 'amigos' })}
                role={meu ? undefined : 'button'}
                tabIndex={meu ? undefined : 0}
                onKeyDown={(e) => { if (!meu && e.key === 'Enter' && onNavigate) onNavigate('perfil-publico', { id: post.autorUid, origem: 'amigos' }) }}
                title={meu ? undefined : 'Ver perfil'}
                className={`flex items-center gap-2 px-3 pt-3 pb-2 ${meu ? '' : 'cursor-pointer hover:opacity-80 transition-opacity'}`}
              >
                <div className="w-8 h-8 shrink-0 bg-gray-800 rounded-full flex items-center justify-center font-bold text-brand text-xs border border-gray-700">
                  {apelido[0].toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold truncate" style={corNick ? { color: corNick } : { color: '#fff' }}>
                    @{apelido}{meu ? ' (você)' : ''}
                  </p>
                  <p className="text-[10px] text-gray-500">
                    treinou {tempoDesdeCheckin(post.data)}
                    {post.data ? ` • ${new Date(`${post.data}T12:00:00`).toLocaleDateString('pt-BR')}` : ''}
                  </p>
                </div>
              </div>
              {post.foto ? (
                <img
                  src={post.foto}
                  alt={`Check-in de @${apelido}`}
                  className="w-full object-cover max-h-64"
                  loading="lazy" decoding="async"
                />
              ) : null}
              <div className="px-3 py-2 space-y-2">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleCurtir(post)}
                    disabled={meu}
                    aria-label={jaCurtiu ? 'Descurtir check-in' : 'Curtir check-in'}
                    className={`flex items-center gap-1.5 text-xs font-bold ${jaCurtiu ? 'text-red-400' : 'text-gray-400'} ${meu ? 'opacity-60' : 'hover:text-red-400'}`}
                  >
                    <Heart className="icone" fill={jaCurtiu ? 'currentColor' : 'none'} aria-hidden="true" />
                    {acoes.curtidas.length > 0 ? acoes.curtidas.length : 'Curtir'}
                  </button>
                  <span className="text-xs text-gray-500 flex items-center gap-1.5">
                    <MessageCircle className="icone" aria-hidden="true" />
                    {acoes.comentarios.length > 0 ? `${acoes.comentarios.length} comentário${acoes.comentarios.length === 1 ? '' : 's'}` : 'Comentar'}
                  </span>
                </div>
                {acoes.comentarios.length > 0 && (
                  <div className="space-y-1">
                    {acoes.comentarios.map((c) => (
                      <p key={c.id} className={`text-xs text-gray-300 leading-snug ${c.pendente ? 'opacity-60' : ''}`}>
                        <span className="font-bold text-white">@{apelidoPorUid[c.deUid] || 'atleta'}</span>{' '}
                        {c.texto}
                        {c.pendente ? <span className="text-gray-500"> · enviando...</span> : null}
                      </p>
                    ))}
                  </div>
                )}
                {!meu && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={textoComentario[post.id] || ''}
                      onChange={(e) => setTextoComentario((prev) => ({ ...prev, [post.id]: e.target.value }))}
                      onKeyDown={(e) => { if (e.key === 'Enter') handleComentar(post) }}
                      placeholder="Escreva um comentário..."
                      maxLength={200}
                      className="flex-1 min-w-0 bg-gray-900 border border-gray-700 px-3 py-2 rounded-lg text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand"
                    />
                    <button
                      type="button"
                      onClick={() => handleComentar(post)}
                      disabled={!((textoComentario[post.id] || '').trim()) || enviandoComentario[post.id]}
                      className="bg-brand text-black font-bold px-3 py-2 rounded-lg text-xs hover:opacity-90 disabled:opacity-50 shrink-0"
                    >
                      {enviandoComentario[post.id] ? '...' : 'Enviar'}
                    </button>
                  </div>
                )}
              </div>
            </article>
          )
        })}
      </div>
      {posts.length > visiveis && (
        <button
          type="button"
          onClick={() => setVisiveis((v) => v + POR_PAGINA)}
          className="w-full text-center text-xs text-brand font-bold hover:underline py-1"
        >
          Carregar mais ({posts.length - visiveis} restantes)
        </button>
      )}
    </div>
  )
}
