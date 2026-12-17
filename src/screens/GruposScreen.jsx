import React, { useState, useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { db } from '../firebase'
import {
  collection,
  addDoc,
  onSnapshot,
  query,
  where,
  doc,
  deleteDoc,
  arrayRemove,
  getDoc,
  getDocs,
  limit,
  orderBy,
  writeBatch
} from 'firebase/firestore'
import { buscarUsuarioPorNick, buscarUsuariosPorListaIds, nomeExibicao } from '../utils/firestoreHelpers'
import { corNickname } from '../utils/loja'
import {
  cancelarConviteCla,
  convidarParaCla,
  idConviteCla,
  responderConviteCla,
} from '../utils/convitesCla'
import Modal from '../components/Modal'
import EstadoVazio from '../components/EstadoVazio'
import { LogOut, Mail, MailOpen, Shield, Trash2, UserMinus, UserPlus, UsersRound } from 'lucide-react'

export default function GruposScreen({ onNavigate, embutida = false }) {
  const { user, usuarioDados } = useAuth()
  const toast = useToast()
  
  const [nomeGrupo, setNomeGrupo] = useState('')
  const nomeGrupoRef = useRef(null)
  const [grupos, setGrupos] = useState([])
  const [meusAmigosDetalhe, setMeusAmigosDetalhe] = useState([])
  const [loading, setLoading] = useState(false)
  const [grupoSelecionado, setGrupoSelecionado] = useState(null)
  const [nickParaConvidar, setNickParaConvidar] = useState('')
  // Estado de carregamento da lista de clãs: true até o primeiro
  // snapshot (ou erro) — sem ele, a tela mostra "nenhum clã" enquanto
  // os dados ainda estão chegando (falso estado vazio).
  const [carregandoGrupos, setCarregandoGrupos] = useState(true)
  const [erroGrupos, setErroGrupos] = useState(false)
  const [tentativaGrupos, setTentativaGrupos] = useState(0)
  // Perfis de TODOS os membros do clã selecionado (não só amigos):
  // sem isso, membro não-amigo aparece como "ID: ...abc123".
  const [membrosDetalhe, setMembrosDetalhe] = useState([])
  const [carregandoMembros, setCarregandoMembros] = useState(false)
  // Sugestões de nickname enquanto digita (busca por prefixo).
  const [sugestoesNick, setSugestoesNick] = useState([])
  const [buscandoNick, setBuscandoNick] = useState(false)
  // Convites de clã recebidos (para mim) e enviados (do clã selecionado).
  const [convitesRecebidos, setConvitesRecebidos] = useState([])
  const [convitesEnviados, setConvitesEnviados] = useState([])
  const [respondendoConvite, setRespondendoConvite] = useState(null)
  // Confirmação dentro do app para sair/remover/apagar clã. Antes era
  // window.confirm: em alguns ambientes (PWA/automação) o diálogo
  // nativo é dispensado sem aparecer e o clique morria em silêncio —
  // sem confirmação, sem toast, sem sair do clã (validação 12 dez).
  const [confirmacao, setConfirmacao] = useState(null)
  const [executandoConfirmacao, setExecutandoConfirmacao] = useState(false)

  // Espelho de grupoSelecionado para uso dentro do onSnapshot sem
  // incluí-lo nas dependências (evitaria recriar a escuta em loop)
  const grupoSelecionadoRef = useRef(null)
  useEffect(() => {
    grupoSelecionadoRef.current = grupoSelecionado
  }, [grupoSelecionado])

  const amigosUids = usuarioDados?.amigos || []

  // Carregar dados detalhados da lista de amigos
  useEffect(() => {
    let mounted = true

    async function loadAmigos() {
      if (!amigosUids.length) {
        if (mounted) setMeusAmigosDetalhe([])
        return
      }

      try {
        const promises = amigosUids.map((uid) => getDoc(doc(db, 'users', uid)))
        const snapshots = await Promise.all(promises)
        
        const lista = snapshots
          .filter((snap) => snap.exists())
          .map((snap) => ({ id: snap.id, ...snap.data() }))

        if (mounted) setMeusAmigosDetalhe(lista)
      } catch (err) {
        console.error("Erro ao carregar lista de amigos:", err)
      }
    }

    loadAmigos()
    return () => { mounted = false }
  }, [JSON.stringify(amigosUids)])

  // Carregar os grupos do usuário em tempo real
  useEffect(() => {
    if (!user?.uid) return

    setCarregandoGrupos(true)
    setErroGrupos(false)

    const q = query(
      collection(db, 'grupos'),
      where('membros', 'array-contains', user.uid)
    )

    const unsub = onSnapshot(q, (snapshot) => {
      const lista = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
      setGrupos(lista)
      setCarregandoGrupos(false)

      const selecionadoAtual = grupoSelecionadoRef.current
      if (selecionadoAtual) {
        const atualizado = lista.find(g => g.id === selecionadoAtual.id)
        if (atualizado) setGrupoSelecionado(atualizado)
        else setGrupoSelecionado(null)
      }
    }, (err) => {
      console.error('Erro ao carregar clãs:', err)
      setCarregandoGrupos(false)
      setErroGrupos(true)
      toast.showToast('Não foi possível carregar seus clãs.', 'error')
    })

    return () => unsub()
  }, [user?.uid, tentativaGrupos])

  // Convites de clã recebidos (pendentes ou aceitos sem entrar): escuta
  // só por convidadoUid (1 where — sem índice composto); o filtro de
  // status é no cliente. A lista some sozinha quando entro no clã.
  useEffect(() => {
    if (!user?.uid) return
    const q = query(
      collection(db, 'convites_cla'),
      where('convidadoUid', '==', user.uid)
    )
    const unsub = onSnapshot(q, (snapshot) => {
      setConvitesRecebidos(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })))
    }, (err) => {
      console.error('Erro ao carregar convites de clã:', err)
    })
    return () => unsub()
  }, [user?.uid])

  // Convites enviados do clã selecionado (só o líder vê): escuta por
  // convidadoPor (1 where — sem índice composto); o filtro por clã e
  // por status pendente é no cliente.
  useEffect(() => {
    if (!grupoSelecionado?.id || grupoSelecionado.criadorUid !== user?.uid) {
      setConvitesEnviados([])
      return
    }
    const q = query(
      collection(db, 'convites_cla'),
      where('convidadoPor', '==', user.uid)
    )
    const unsub = onSnapshot(q, (snapshot) => {
      setConvitesEnviados(snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((c) => c.grupoId === grupoSelecionado.id && c.status === 'pendente'))
    }, (err) => {
      console.error('Erro ao carregar convites enviados:', err)
    })
    return () => unsub()
  }, [grupoSelecionado?.id, user?.uid])

  // Carregar os perfis de TODOS os membros do clã selecionado (amigos
  // ou não), para exibir o nickname em vez de "ID: ...abc123".
  const membrosSelecionadosKey = JSON.stringify(grupoSelecionado?.membros || [])
  useEffect(() => {
    const membros = grupoSelecionado?.membros || []
    if (membros.length === 0) {
      setMembrosDetalhe([])
      setCarregandoMembros(false)
      return
    }
    let cancelado = false
    setCarregandoMembros(true)
    buscarUsuariosPorListaIds(membros)
      .then((perfis) => {
        if (!cancelado) {
          setMembrosDetalhe(perfis)
          setCarregandoMembros(false)
        }
      })
      .catch((err) => {
        console.error('Erro ao carregar membros do clã:', err)
        if (!cancelado) setCarregandoMembros(false)
      })
    return () => { cancelado = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grupoSelecionado?.id, membrosSelecionadosKey])

  // Sugestões de nickname enquanto digita: busca por prefixo com
  // orderBy('nickname') (mesma consulta da busca de AmigosScreen).
  useEffect(() => {
    const termo = nickParaConvidar.trim().toLowerCase()
    if (!termo || !user?.uid || !grupoSelecionado) {
      setSugestoesNick([])
      return
    }
    let cancelado = false
    setBuscandoNick(true)
    async function buscar() {
      try {
        const q = query(
          collection(db, 'users'),
          where('nickname', '>=', termo),
          where('nickname', '<=', termo + '\uf8ff'),
          orderBy('nickname'),
          limit(25)
        )
        const snap = await getDocs(q)
        if (cancelado) return
        setSugestoesNick(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((u) => u.id !== user.uid)
        )
      } catch (err) {
        console.error('Erro ao buscar sugestões de nickname:', err)
        if (!cancelado) setSugestoesNick([])
      } finally {
        if (!cancelado) setBuscandoNick(false)
      }
    }
    buscar()
    return () => { cancelado = true }
  }, [nickParaConvidar, user?.uid, grupoSelecionado])

  // Criar novo Clã
  const handleCriarGrupo = async (e) => {
    e.preventDefault()
    if (!nomeGrupo.trim()) {
      toast.showToast('Digite um nome para o clã.', 'error')
      return
    }

    setLoading(true)
    try {
      await addDoc(collection(db, 'grupos'), {
        nome: nomeGrupo.trim(),
        criadorUid: user.uid,
        membros: [user.uid],
        criadoEm: new Date().toISOString()
      })

      setNomeGrupo('')
      toast.showToast('Clã criado com sucesso!', 'success')
    } catch (err) {
      toast.showToast('Erro ao criar clã.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Apagar Clã (só o criador — verificado aqui e nas regras).
  // Apaga primeiro as mensagens do chat em lotes (o criador pode
  // apagar qualquer mensagem do clã) e só depois o documento do clã:
  // se o documento fosse apagado antes, as mensagens ficariam órfãs
  // e sem permissão de exclusão pelo cliente.
  const handleApagarGrupo = (grupo) => {
    if (grupo.criadorUid !== user.uid) {
      return toast.showToast('Apenas o líder pode apagar o clã.', 'error')
    }
    setConfirmacao({ tipo: 'apagar', grupo })
  }

  const executarApagarGrupo = async (grupo) => {
    // Mensagens em lotes de 400 (o teto do lote é 500 escritas).
    let restam = true
    while (restam) {
      const snap = await getDocs(query(collection(db, 'grupos', grupo.id, 'mensagens'), limit(400)))
      if (snap.empty) {
        restam = false
        break
      }
      const lote = writeBatch(db)
      snap.docs.forEach((d) => lote.delete(d.ref))
      await lote.commit()
    }
    await deleteDoc(doc(db, 'grupos', grupo.id))
    setGrupoSelecionado(null)
    toast.showToast('Clã apagado com sucesso.', 'info')
  }

  // Convidar Membro pelo UID (Clique direto da Lista)
  // M-5: só o criador (líder) do clã convida — as regras do Firestore
  // negam o convite de qualquer outro membro. O convidado entra só
  // depois de aceitar (ver utils/convitesCla.js).
  const handleConvidarParaCla = async (grupo, amigoUid) => {
    if (!grupo) return
    if (grupo.criadorUid !== user?.uid) {
      return toast.showToast('Só o líder do clã pode convidar membros.', 'error')
    }

    const res = await convidarParaCla({ grupo, convidadoUid: amigoUid, convidadoPorUid: user.uid, convidadoPorNome: nomeExibicao(usuarioDados) })
    if (res.sucesso) {
      toast.showToast('Convite enviado! A pessoa entra no clã ao aceitar.', 'success')
    } else {
      toast.showToast(res.erro || 'Erro ao enviar convite.', 'error')
    }
  }

  // Convidar Membro por Nickname
  const handleConvidarMembroPorNick = async (e) => {
    e.preventDefault()
    if (!nickParaConvidar.trim() || !grupoSelecionado) return

    try {
      const usuarioEncontrado = await buscarUsuarioPorNick(nickParaConvidar.trim())
      if (!usuarioEncontrado) {
        return toast.showToast(
          'Usuário não encontrado! Confira a grafia — nicknames diferenciam letras e _.',
          'error'
        )
      }

      await handleConvidarParaCla(grupoSelecionado, usuarioEncontrado.id)
      setNickParaConvidar('')
      setSugestoesNick([])
    } catch (err) {
      toast.showToast('Erro ao buscar usuário.', 'error')
    }
  }

  // Responder convite recebido: aceitar entra no clã; recusar só marca.
  const handleResponderConvite = async (convite, aceitar) => {
    if (!user?.uid || respondendoConvite) return
    setRespondendoConvite(convite.id)
    const res = await responderConviteCla({ convite, aceitar, uid: user.uid })
    setRespondendoConvite(null)
    if (res.sucesso) {
      toast.showToast(
        aceitar ? `Bem-vindo ao clã ${convite.grupoNome}!` : 'Convite recusado.',
        aceitar ? 'success' : 'info'
      )
    } else {
      toast.showToast(res.erro || 'Não foi possível responder.', 'error')
    }
  }

  // Cancelar convite enviado (só quem convidou, enquanto pendente).
  const handleCancelarConvite = async (convite) => {
    const res = await cancelarConviteCla({ convite, uid: user?.uid })
    if (res.sucesso) {
      toast.showToast('Convite cancelado.', 'info')
    } else {
      toast.showToast(res.erro || 'Não foi possível cancelar.', 'error')
    }
  }

  // Sair do clã (membro comum): remove o PRÓPRIO uid de `membros`.
  // O líder NÃO pode sair por aqui — sem ele o clã ficaria sem
  // administrador (ninguém mais poderia gerenciar membros nem apagar
  // o clã pelo app). A transferência de liderança ainda não existe no
  // app, então o líder só sai apagando o clã. A regra do Firestore
  // permite que um membro remova só o próprio uid (ver firestore.rules).
  const handleSairDoCla = (grupo) => {
    if (!grupo || !user?.uid) return
    if (grupo.criadorUid === user.uid) {
      return toast.showToast(
        'Você é o líder do clã. Para sair, apague o clã.',
        'error'
      )
    }
    setConfirmacao({ tipo: 'sair', grupo })
  }

  const executarSairDoCla = async (grupo) => {
    // Lote atômico: remover-se de `membros` + apagar o convite aceito
    // (sem apagar, ele continuava válido e dava para voltar ao clã
    // sozinho pela auto-adição). Se qualquer escrita for negada, nada
    // muda e o erro aparece — antes o delete do convite era
    // best-effort silencioso depois da remoção.
    const lote = writeBatch(db)
    lote.update(doc(db, 'grupos', grupo.id), {
      membros: arrayRemove(user.uid)
    })
    lote.delete(doc(db, 'convites_cla', idConviteCla(grupo.id, user.uid)))
    await lote.commit()
    setGrupoSelecionado(null)
    toast.showToast('Você saiu do clã.', 'info')
  }

  // Remover Membro do Clã
  // M-5: só o criador (líder) do clã remove membros.
  const handleRemoverMembro = (membroUid) => {
    if (!grupoSelecionado) return
    if (grupoSelecionado.criadorUid !== user?.uid) {
      return toast.showToast('Só o líder do clã pode remover membros.', 'error')
    }
    // O líder não pode remover a si mesmo: sem ele o clã ficaria sem
    // administrador (ninguém mais poderia gerenciar membros nem apagar
    // o clã pelo app). Para sair, o líder precisa antes apagar o clã.
    if (membroUid === user?.uid) {
      return toast.showToast('O líder não pode remover a si mesmo do clã.', 'error')
    }
    setConfirmacao({ tipo: 'remover', grupo: grupoSelecionado, membroUid })
  }

  const executarRemoverMembro = async (grupo, membroUid) => {
    // Mesmo lote atômico da saída: remove de `membros` e apaga o
    // convite aceito do removido (senão ele se readicionava sozinho).
    const lote = writeBatch(db)
    lote.update(doc(db, 'grupos', grupo.id), {
      membros: arrayRemove(membroUid)
    })
    lote.delete(doc(db, 'convites_cla', idConviteCla(grupo.id, membroUid)))
    await lote.commit()
    toast.showToast('Membro removido do clã.', 'info')
  }

  // Executa a ação confirmada no modal; falha vira toast de erro
  // honesto (nada de clique silencioso) e o modal continua aberto
  // para tentar de novo.
  const handleConfirmarAcao = async () => {
    if (!confirmacao || executandoConfirmacao) return
    setExecutandoConfirmacao(true)
    try {
      if (confirmacao.tipo === 'sair') await executarSairDoCla(confirmacao.grupo)
      else if (confirmacao.tipo === 'remover') await executarRemoverMembro(confirmacao.grupo, confirmacao.membroUid)
      else if (confirmacao.tipo === 'apagar') await executarApagarGrupo(confirmacao.grupo)
      setConfirmacao(null)
    } catch (err) {
      console.error('Erro na ação do clã:', err)
      const mensagens = {
        sair: 'Não foi possível sair do clã. Tente de novo.',
        remover: 'Não foi possível remover o membro. Tente de novo.',
        apagar: 'Não foi possível apagar o clã. Tente de novo.',
      }
      toast.showToast(mensagens[confirmacao.tipo] || 'Não foi possível concluir. Tente de novo.', 'error')
    } finally {
      setExecutandoConfirmacao(false)
    }
  }

  // Convites recebidos que ainda pedem ação: pendentes, ou aceitos
  // cuja entrada no clã falhou (mostram "Entrar no clã" de novo). Já
  // some quando entro no clã (o grupo passa a estar em `grupos`).
  const convitesVisiveis = convitesRecebidos.filter(
    (c) => (c.status === 'pendente' || c.status === 'aceito') && !grupos.some((g) => g.id === c.grupoId)
  )

  return (
    <section className="space-y-4">
      {/* Título grande some quando embutida na aba Clãs de Amigos */}
      {!embutida && (
        <h2 className="text-2xl font-bold text-brand flex items-center gap-2">
          <Shield className="icone" aria-hidden="true" /> Clãs & Grupos
        </h2>
      )}

      {/* Convites recebidos para entrar em clãs */}
      {convitesVisiveis.length > 0 && (
        <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
          <h3 className="font-bold text-white text-sm flex items-center gap-2">
            <MailOpen className="icone text-brand" aria-hidden="true" /> Convites para clãs
          </h3>
          <div className="space-y-2">
            {convitesVisiveis.map((convite) => {
              const aceitoSemEntrar = convite.status === 'aceito'
              return (
                <div key={convite.id} className="bg-gray-900 p-3 rounded-lg border border-gray-800 space-y-2">
                  <p className="text-xs text-gray-200">
                    Você foi convidado para o clã <span className="font-bold text-white">{convite.grupoNome}</span>.
                  </p>
                  {aceitoSemEntrar && (
                    <p className="text-[11px] text-gray-500">Convite aceito — toque para entrar no clã.</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleResponderConvite(convite, true)}
                      disabled={respondendoConvite === convite.id}
                      className="flex-1 bg-brand text-black font-bold px-3 py-2.5 rounded-lg text-xs hover:opacity-90 disabled:opacity-50"
                    >
                      {respondendoConvite === convite.id ? 'Entrando...' : aceitoSemEntrar ? 'Entrar no clã' : 'Aceitar e entrar'}
                    </button>
                    {!aceitoSemEntrar && (
                      <button
                        onClick={() => handleResponderConvite(convite, false)}
                        disabled={respondendoConvite === convite.id}
                        className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 font-bold px-3 py-2.5 rounded-lg text-xs hover:border-red-400 disabled:opacity-50"
                      >
                        Recusar
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Form Criar Clã */}
      <div className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
        <h3 className="font-bold text-white text-sm">Criar novo Clã</h3>
        <form onSubmit={handleCriarGrupo} className="flex gap-2">
          <input
            ref={nomeGrupoRef}
            type="text"
            placeholder="Nome do Clã"
            value={nomeGrupo}
            maxLength={30}
            onChange={(e) => setNomeGrupo(e.target.value)}
            className="flex-1 bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
          />
          <button
            type="submit"
            disabled={loading}
            className="bg-brand text-black font-bold px-4 py-2 rounded-lg text-xs disabled:opacity-50"
          >
            + Criar
          </button>
        </form>
      </div>

      {/* Lista de Clãs */}
      <div className="space-y-3">
        <h3 className="font-bold text-gray-300 text-sm">Seus Clãs</h3>
        {carregandoGrupos ? (
          <p className="text-xs text-gray-500 text-center py-6 animate-pulse">A carregar clãs...</p>
        ) : erroGrupos ? (
          <div className="bg-cardBg p-4 rounded-xl border border-gray-800 text-center space-y-2">
            <p className="text-red-400 text-sm font-bold">Não foi possível carregar seus clãs.</p>
            <button
              onClick={() => setTentativaGrupos((t) => t + 1)}
              className="text-xs text-brand font-bold underline"
            >
              Tentar novamente
            </button>
          </div>
        ) : grupos.length === 0 ? (
          <EstadoVazio
            icone="shield"
            titulo="Você ainda não participa de nenhum clã."
            texto="Crie o seu clã aqui em cima e convide seus amigos, ou peça um convite para entrar no clã de alguém. O chat e os desafios do grupo aparecem aqui."
            acaoLabel="Criar meu clã"
            onAcao={() => {
              nomeGrupoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
              nomeGrupoRef.current?.focus()
            }}
          />
        ) : (
          <div className="space-y-3">
            {grupos.map((grupo) => {
              const souCriador = grupo.criadorUid === user?.uid
              const isSelected = grupoSelecionado?.id === grupo.id

              return (
                <div key={grupo.id} className="bg-cardBg p-4 rounded-xl border border-gray-800 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="font-bold text-white text-base flex items-center gap-2">
                        {grupo.nome}
                        {souCriador && (
                          <span className="bg-brand/20 text-brand text-[9px] px-2 py-0.5 rounded border border-brand/40 font-semibold">
                            Líder
                          </span>
                        )}
                      </h4>
                      <p className="text-xs text-gray-400">{grupo.membros?.length || 0} {(grupo.membros?.length || 0) === 1 ? 'membro' : 'membros'}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setGrupoSelecionado(isSelected ? null : grupo)}
                        className="bg-gray-800 text-gray-300 text-xs px-3 py-1.5 rounded-lg border border-gray-700 hover:text-white"
                      >
                        <UsersRound className="icone mr-1" aria-hidden="true" />
                        {isSelected ? 'Ocultar' : 'Membros'}
                      </button>

                      <button
                        onClick={() =>
                          onNavigate('chat', {
                            tipo: 'grupo',
                            id: grupo.id,
                            nome: grupo.nome
                          })
                        }
                        className="bg-brand text-black font-bold text-xs px-3 py-1.5 rounded-lg hover:opacity-90"
                      >
                        Chat
                      </button>
                    </div>
                  </div>

                  {/* Painel de Gestão de Membros */}
                  {isSelected && (
                    <div className="pt-3 border-t border-gray-800 space-y-4">
                      
                      {/* Seleção Rápida da Lista de Amigos — só o líder convida (M-5) */}
                      {!souCriador && (
                        <p className="text-[11px] text-gray-500 italic">Só o líder do clã pode convidar membros.</p>
                      )}
                      {souCriador && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-brand flex items-center gap-1">
                          <UserPlus className="icone" aria-hidden="true" /> Convidar Amigos Rápidos:
                        </p>
                        {meusAmigosDetalhe.length === 0 ? (
                          <p className="text-[11px] text-gray-500 italic">Você não tem amigos adicionados ainda.</p>
                        ) : (
                          <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-1">
                            {meusAmigosDetalhe.map((amigo) => {
                              const jáEhMembro = grupo.membros.includes(amigo.id)
                              const jáConvidado = convitesEnviados.some((c) => c.convidadoUid === amigo.id)
                              return (
                                <div
                                  key={amigo.id}
                                  className="flex items-center justify-between bg-gray-900 p-2 rounded border border-gray-800"
                                >
                                  <div>
                                    <p className="text-xs font-semibold" style={corNickname(amigo) ? { color: corNickname(amigo) } : { color: '#fff' }}>@{nomeExibicao(amigo)}</p>
                                  </div>
                                  {jáEhMembro ? (
                                    <span className="text-[10px] text-gray-500 italic">No Clã</span>
                                  ) : jáConvidado ? (
                                    <span className="text-[10px] text-gray-500 italic">Convidado</span>
                                  ) : (
                                    <button
                                      onClick={() => handleConvidarParaCla(grupo, amigo.id)}
                                      className="bg-brand text-black font-bold px-2.5 py-1 rounded text-[11px] hover:opacity-90"
                                    >
                                      + Convidar
                                    </button>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                      )}

                      {/* Convites enviados aguardando resposta — só o líder vê; pode cancelar. */}
                      {souCriador && convitesEnviados.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-brand flex items-center gap-1">
                            <Mail className="icone" aria-hidden="true" /> Convites enviados:
                          </p>
                          <div className="space-y-1.5">
                            {convitesEnviados.map((convite) => {
                              const perfil = meusAmigosDetalhe.find((a) => a.id === convite.convidadoUid)
                              const rotulo = perfil ? `@${nomeExibicao(perfil)}` : `ID: ...${convite.convidadoUid.slice(-6)}`
                              return (
                                <div key={convite.id} className="flex items-center justify-between bg-gray-900 p-2 rounded border border-gray-800">
                                  <p className="text-xs text-gray-300">{rotulo} <span className="text-gray-500 italic">— aguardando</span></p>
                                  <button
                                    onClick={() => handleCancelarConvite(convite)}
                                    className="text-red-400 hover:text-red-300 text-[11px]"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* Busca Manual por Nickname — só o líder convida (M-5) */}
                      {souCriador && (
                      <div className="space-y-2">
                        <form onSubmit={handleConvidarMembroPorNick} className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Ou busque por nickname"
                            value={nickParaConvidar}
                            onChange={(e) => setNickParaConvidar(e.target.value)}
                            className="flex-1 bg-gray-900 border border-gray-700 px-3 py-1.5 rounded text-xs text-white focus:outline-none focus:border-brand"
                          />
                          <button
                            type="submit"
                            className="bg-gray-800 text-gray-300 border border-gray-700 font-bold px-3 py-1.5 rounded text-xs hover:text-white"
                          >
                            Buscar
                          </button>
                        </form>
                        {/* Sugestões enquanto digita: tocar preenche o campo */}
                        {nickParaConvidar.trim() !== '' && (
                          <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                            {buscandoNick && (
                              <p className="text-[11px] text-gray-500 italic px-1">Buscando...</p>
                            )}
                            {!buscandoNick && sugestoesNick.length === 0 && (
                              <p className="text-[11px] text-gray-500 italic px-1">Nenhum usuário com esse começo de nickname.</p>
                            )}
                            {sugestoesNick.map((u) => (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => { setNickParaConvidar(nomeExibicao(u)); setSugestoesNick([]) }}
                                className="w-full text-left bg-gray-900 px-3 py-1.5 rounded border border-gray-800 text-xs font-semibold hover:border-brand"
                                style={corNickname(u) ? { color: corNickname(u) } : { color: '#fff' }}
                              >
                                @{nomeExibicao(u)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      )}

                      {/* Integrantes Atuais — o selo "Administrador"
                          deixa claro quem é o líder do clã (criadorUid);
                          a seção se chama "Gerenciar membros" só para o
                          admin, que é quem vê as ações de remover. */}
                      <div className="space-y-1">
                        <p className="text-[10px] text-gray-400 font-bold uppercase">
                          {souCriador ? 'Gerenciar membros:' : 'Membros do Clã:'}
                        </p>
                        {grupo.membros.map((membroUid) => {
                          const ehAdmin = membroUid === grupo.criadorUid
                          // Perfil de QUALQUER membro do clã (amigo ou
                          // não); enquanto busca, mostra "Carregando..."
                          // em vez de "ID: ...abc123".
                          const perfilMembro = membrosDetalhe.find((a) => a.id === membroUid)
                          const rotulo = membroUid === user?.uid
                            ? 'Você'
                            : perfilMembro
                              ? `@${nomeExibicao(perfilMembro)}`
                              : carregandoMembros
                                ? 'Carregando...'
                                : `ID: ...${membroUid.slice(-6)}`
                          return (
                            <div
                              key={membroUid}
                              className="flex items-center justify-between bg-gray-900/60 px-3 py-1.5 rounded text-xs border border-gray-800"
                            >
                              <span className="text-gray-300 flex items-center gap-1.5">
                                {rotulo}
                                {ehAdmin && (
                                  <span className="bg-brand/20 text-brand text-[9px] px-1.5 py-0.5 rounded border border-brand/40 font-semibold">
                                    Administrador
                                  </span>
                                )}
                              </span>
                              {souCriador && membroUid !== user?.uid && (
                                <button
                                  onClick={() => handleRemoverMembro(membroUid)}
                                  className="text-red-400 hover:text-red-300 text-[11px]"
                                  title="Remover do Clã"
                                >
                                  <UserMinus className="icone" aria-hidden="true" /> Remover
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>

                      {/* Sair do clã: membro comum remove o próprio uid;
                          o líder é bloqueado com explicação (ver
                          handleSairDoCla) — ele precisa apagar o clã. */}
                      <button
                        onClick={() => handleSairDoCla(grupo)}
                        className="w-full bg-red-500/10 text-red-400 border border-red-500/30 font-bold text-xs px-3 py-2.5 rounded-lg hover:bg-red-500/20 flex items-center justify-center gap-1.5"
                      >
                        <LogOut className="icone" aria-hidden="true" /> Sair do clã
                      </button>

                      {/* Apagar o clã: só o líder, com rótulo, dentro do
                          painel de gestão (antes era só um ícone de
                          lixeira no cabeçalho do cartão). */}
                      {souCriador && (
                        <button
                          onClick={() => handleApagarGrupo(grupo)}
                          className="w-full bg-red-500 text-white font-bold text-xs px-3 py-2.5 rounded-lg hover:bg-red-600 flex items-center justify-center gap-1.5"
                        >
                          <Trash2 className="icone" aria-hidden="true" /> Apagar clã
                        </button>
                      )}

                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Confirmação (sair/remover/apagar) dentro do app — substitui o
          window.confirm, que podia ser dispensado sem aparecer. */}
      <Modal
        open={!!confirmacao}
        onClose={() => { if (!executandoConfirmacao) setConfirmacao(null) }}
        title={
          confirmacao?.tipo === 'sair'
            ? 'Sair do clã'
            : confirmacao?.tipo === 'remover'
              ? 'Remover membro'
              : 'Apagar clã'
        }
      >
        <p className="text-sm text-gray-300">
          {confirmacao?.tipo === 'sair' &&
            `Sair do clã "${confirmacao.grupo.nome}"? Você deixará de ver o chat do clã.`}
          {confirmacao?.tipo === 'remover' &&
            'Deseja remover este membro do clã?'}
          {confirmacao?.tipo === 'apagar' &&
            `Tem certeza que deseja apagar o clã "${confirmacao.grupo.nome}"? O chat e os membros serão apagados juntos.`}
        </p>
        <div className="flex gap-2 mt-4">
          <button
            type="button"
            onClick={() => setConfirmacao(null)}
            disabled={executandoConfirmacao}
            className="flex-1 bg-gray-900 border border-gray-700 text-gray-200 font-bold px-3 py-2.5 rounded-lg text-xs hover:border-gray-500 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirmarAcao}
            disabled={executandoConfirmacao}
            className="flex-1 bg-red-500 text-white font-bold px-3 py-2.5 rounded-lg text-xs hover:bg-red-600 disabled:opacity-50"
          >
            {executandoConfirmacao
              ? 'Aguarde...'
              : confirmacao?.tipo === 'sair'
                ? 'Sair do clã'
                : confirmacao?.tipo === 'remover'
                  ? 'Remover'
                  : 'Apagar clã'}
          </button>
        </div>
      </Modal>
    </section>
  )
}
