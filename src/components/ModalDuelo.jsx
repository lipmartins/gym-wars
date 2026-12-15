import React, { useEffect, useRef, useState } from 'react'
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Modal from './Modal'
import Avatar from './Avatar'
import { nomeExibicao } from '../utils/firestoreHelpers'
import { corNickname, itemEquipadoPorTipo } from '../utils/loja'
import { BONUS_VENCEDOR_DUELO, STATUS_DUELO } from '../utils/duelosConstantes'
// utils/duelos (transações do duelo) só entra por import dinâmico ao
// responder — o popup em si só precisa das constantes e da consulta.
import { semanaId } from '../utils/semana'
import { CalendarDays, ChartLine, HandFist, Trophy } from 'lucide-react'

// Pop-ups de duelo (pedido do Filipe, 11 dez 2026):
// 1) ModalDesafiarDuelo — ao tocar em "Desafiar", explica os benefícios
//    antes de enviar, com Desafiar/Cancelar.
// 2) PopupConviteDuelo — global (montado no App): quando chega um duelo
//    pendente para o usuário logado, mostra quem desafiou + benefícios,
//    com Aceitar/Recusar e um "Decidir depois" discreto. Dispensar sem
//    decidir não mostra de novo na mesma sessão; o convite continua na
//    tela de Duelos e nas notificações.

function BeneficiosDuelo() {
  const itens = [
    {
      icone: CalendarDays,
      texto: 'Disputa de segunda a domingo: vence quem ganhar mais XP na semana (check-ins, metas, tudo conta).',
    },
    {
      icone: Trophy,
      texto: `O vencedor leva +${BONUS_VENCEDOR_DUELO} XP de bônus no fim da semana. Empate, ninguém leva.`,
    },
    {
      icone: ChartLine,
      texto: 'Placar ao vivo na tela de Duelos, para acompanhar quem está na frente.',
    },
    {
      icone: HandFist,
      texto: 'Só 1 duelo por amigo a cada semana — escolha bem o oponente!',
    },
  ]
  return (
    <ul className="space-y-2.5 text-left">
      {itens.map((item) => (
        <li key={item.texto} className="flex items-start gap-2.5">
          <item.icone className="w-4 h-4 text-brand mt-0.5 shrink-0" aria-hidden="true" />
          <span className="text-xs text-gray-300 leading-relaxed">{item.texto}</span>
        </li>
      ))}
    </ul>
  )
}

// Fecha com Esc enquanto o pop-up está aberto (o backdrop e o X já vêm
// do Modal). Não fecha durante o envio/resposta.
function useFecharComEsc(aberto, onFechar) {
  useEffect(() => {
    if (!aberto) return undefined
    const aoTeclar = (e) => {
      if (e.key === 'Escape') onFechar()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [aberto, onFechar])
}

function CabecalhoOponente({ perfil, frase }) {
  const nome = nomeExibicao(perfil)
  const cor = corNickname(perfil)
  return (
    <div className="flex flex-col items-center text-center space-y-2">
      <Avatar
        photoURL={perfil?.photoURL}
        nome={nome}
        size="lg"
        frame={itemEquipadoPorTipo(perfil, 'moldura')}
      />
      <p className="text-sm text-gray-300 leading-relaxed">
        {frase}{' '}
        <span className="font-bold" style={cor ? { color: cor } : { color: '#fff' }}>
          @{nome}
        </span>
        ?
      </p>
    </div>
  )
}

// Pop-up de confirmação ao desafiar alguém. `amigo` é o documento do
// usuário (com id); null = fechado. Quem chama executa o envio de
// verdade em onDesafiar e controla `enviando`.
export function ModalDesafiarDuelo({ amigo, enviando = false, onDesafiar, onCancelar }) {
  const fechar = () => {
    if (!enviando) onCancelar()
  }
  useFecharComEsc(Boolean(amigo), fechar)
  if (!amigo) return null
  return (
    <Modal open onClose={fechar} title="⚔️ Desafiar para um duelo">
      <div className="space-y-4">
        <CabecalhoOponente perfil={amigo} frase="Pronto para duelar com" />
        <BeneficiosDuelo />
        <p className="text-[11px] text-gray-500 text-center">
          {nomeExibicao(amigo)} recebe o convite e pode aceitar ou recusar. O duelo só começa se aceitar.
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={fechar}
            disabled={enviando}
            className="flex-1 bg-gray-800 text-gray-300 border border-gray-700 font-bold text-sm px-4 py-3 rounded-xl hover:text-white disabled:opacity-50 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onDesafiar}
            disabled={enviando}
            className="flex-1 bg-brand text-black font-bold text-sm px-4 py-3 rounded-xl hover:opacity-90 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            <HandFist className="icone" aria-hidden="true" />
            {enviando ? 'Enviando...' : 'Desafiar'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// Pop-up global de convite recebido. Escuta os duelos pendentes da
// semana atual em que o usuário logado é o desafiado e mostra um por
// vez (o mais antigo primeiro).
export function PopupConviteDuelo() {
  const { user } = useAuth()
  const toast = useToast()
  const [pendentes, setPendentes] = useState([])
  // Duelos dispensados com "Decidir depois" nesta sessão: não voltam a
  // aparecer até o app ser reaberto.
  const [dispensados, setDispensados] = useState(() => new Set())
  const [desafiador, setDesafiador] = useState(null)
  const [respondendo, setRespondendo] = useState(false)
  const perfisRef = useRef({})

  useEffect(() => {
    // Visitante anônimo não tem duelos (e as regras nem deixam ler).
    if (!user?.uid || user.isAnonymous) {
      setPendentes([])
      return undefined
    }
    const q = query(
      collection(db, 'duelos'),
      where('desafiadoUid', '==', user.uid),
      where('status', '==', STATUS_DUELO.PENDENTE),
      where('semanaId', '==', semanaId(new Date()))
    )
    const cancelar = onSnapshot(
      q,
      (snap) => {
        const lista = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => String(a.criadoEm || '').localeCompare(String(b.criadoEm || '')))
        setPendentes(lista)
      },
      (err) => console.error('Erro ao escutar convites de duelo:', err)
    )
    return cancelar
  }, [user?.uid, user?.isAnonymous])

  const dueloAtual = pendentes.find((d) => !dispensados.has(d.id)) || null
  const desafiadorUid = dueloAtual?.desafiadorUid || null

  // Perfil de quem desafiou (avatar/nickname), com cache simples.
  useEffect(() => {
    let cancelado = false
    if (!desafiadorUid) {
      setDesafiador(null)
      return undefined
    }
    const emCache = perfisRef.current[desafiadorUid]
    if (emCache) {
      setDesafiador(emCache)
      return undefined
    }
    setDesafiador(null)
    getDoc(doc(db, 'users', desafiadorUid))
      .then((snap) => {
        if (cancelado) return
        const perfil = snap.exists() ? { id: snap.id, ...snap.data() } : { id: desafiadorUid }
        perfisRef.current[desafiadorUid] = perfil
        setDesafiador(perfil)
      })
      .catch((err) => {
        console.error('Erro ao carregar quem desafiou:', err)
        if (!cancelado) setDesafiador({ id: desafiadorUid })
      })
    return () => { cancelado = true }
  }, [desafiadorUid])

  const decidirDepois = () => {
    if (!dueloAtual || respondendo) return
    setDispensados((anterior) => new Set(anterior).add(dueloAtual.id))
  }
  useFecharComEsc(Boolean(dueloAtual), decidirDepois)

  // Pré-carga em segundo plano do módulo de duelos quando o convite
  // aparece: tocar em Aceitar/Recusar não espera a rede.
  useEffect(() => {
    if (dueloAtual) import('../utils/duelos').catch(() => {})
  }, [dueloAtual])

  if (!dueloAtual) return null

  const responder = async (aceitar) => {
    if (respondendo) return
    setRespondendo(true)
    let resultado
    try {
      const { responderDuelo } = await import('../utils/duelos')
      resultado = await responderDuelo(dueloAtual.id, user.uid, aceitar)
    } catch (err) {
      // Falha ao carregar o módulo (ex.: sem rede): destrava o botão e
      // avisa, em vez de deixar o popup preso em "respondendo".
      console.error('Erro ao responder o desafio:', err)
      setRespondendo(false)
      toast.showToast('Não foi possível responder agora. Verifique sua conexão e tente novamente.', 'error')
      return
    }
    setRespondendo(false)
    if (!resultado.sucesso) {
      toast.showToast(resultado.erro || 'Erro ao responder o desafio.', 'error')
      return
    }
    // A escuta remove o duelo da lista sozinha; dispensar também evita
    // qualquer piscada do mesmo convite.
    setDispensados((anterior) => new Set(anterior).add(dueloAtual.id))
    toast.showToast(
      aceitar ? 'Duelo aceito! Que vença o melhor. ⚔️' : 'Duelo recusado.',
      aceitar ? 'success' : 'info'
    )
  }

  return (
    <Modal open onClose={decidirDepois} title="⚔️ Você foi desafiado!">
      <div className="space-y-4">
        <CabecalhoOponente perfil={desafiador} frase="Aceita duelar contra" />
        <BeneficiosDuelo />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => responder(false)}
            disabled={respondendo}
            className="flex-1 bg-gray-800 text-gray-300 border border-gray-700 font-bold text-sm px-4 py-3 rounded-xl hover:text-white disabled:opacity-50 cursor-pointer"
          >
            Recusar
          </button>
          <button
            type="button"
            onClick={() => responder(true)}
            disabled={respondendo}
            className="flex-1 bg-brand text-black font-bold text-sm px-4 py-3 rounded-xl hover:opacity-90 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            <HandFist className="icone" aria-hidden="true" />
            {respondendo ? 'Respondendo...' : 'Aceitar'}
          </button>
        </div>
        <button
          type="button"
          onClick={decidirDepois}
          disabled={respondendo}
          className="w-full text-center text-[11px] text-gray-500 hover:text-gray-300 underline disabled:opacity-50 cursor-pointer"
        >
          Decidir depois
        </button>
      </div>
    </Modal>
  )
}
