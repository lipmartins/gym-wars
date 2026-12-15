import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { pushConfigurado, estadoPermissaoPush } from '../utils/pushEstado'
// utils/pushNotificacoes (token FCM, service worker) só entra por
// import dinâmico ao renovar o token ou ativar o lembrete — decidir
// se oferece o modal só precisa das checagens leves acima.
import { atualizarDadosPrivados } from '../utils/perfilPrivado'
import { ehIOS, jaInstalado } from '../utils/instalarApp'
import { deveBloquearEmailNaoConfirmado } from '../utils/verificacaoEmail'

// Oferta do lembrete inteligente de check-in (pedido do dono,
// 14 dez 2026): logo após o login com e-mail confirmado, uma única
// vez, um modal amigável oferece o aviso no celular 30–60 min antes
// do horário típico de treino. Recusou = não insiste (a reoferta é o
// botão "Ativar lembrete de treino" no Perfil). No iPhone sem o app
// instalado, push não existe: mostra a orientação de instalar em vez
// de pedir uma permissão que falharia — e, se a pessoa instalar
// depois, a oferta volta uma vez.
//
// Sem a chave VAPID configurada (VITE_FIREBASE_VAPID_KEY), nada
// aparece: oferecer algo que ainda não funciona só geraria recusa.
//
// A decisão fica no aparelho (localStorage por uid); o aceite também
// grava `lembreteCheckinAtivo` no documento privado, que é o que o
// servidor consulta antes de enviar.

// v2 (14 dez 2026): a v1 podia ficar marcada sem exibição real — o
// modal esperava para sempre a flag LOCAL do tutorial, que nunca é
// gravada para quem já viu o tutorial pela flag da conta (o dono).
// Trocar a chave faz quem nunca viu o pop-up ver uma vez.
const chaveOferta = (uid) => `gymwars:lembreteCheckinOferta:v2:${uid}`
const chaveTutorial = (uid) => `gymwars:tutorialVisto:${uid}`

function lerOferta(uid) {
  try {
    return localStorage.getItem(chaveOferta(uid))
  } catch {
    return null
  }
}

function gravarOferta(uid, valor) {
  try {
    localStorage.setItem(chaveOferta(uid), valor)
  } catch {
    // Sem localStorage (modo privado): a oferta pode voltar no próximo
    // login — incômodo menor que travar o app.
  }
}

export default function ModalLembreteCheckin() {
  const { user, usuarioDados } = useAuth()
  const toast = useToast()
  const [visivel, setVisivel] = useState(false)
  const [ativando, setAtivando] = useState(false)
  const tokenRenovadoRef = useRef(false)

  const uid = user && !user.isAnonymous ? user.uid : null
  const emailConfirmado = Boolean(user) && !deveBloquearEmailNaoConfirmado(user)
  const iosSemInstalar = ehIOS() && !jaInstalado()

  // Permissão já concedida (ex.: aceitou em outro aparelho/sessão):
  // renova o token deste aparelho em silêncio, uma vez por sessão —
  // token FCM rotaciona e o servidor limpa os mortos.
  useEffect(() => {
    if (!uid || !emailConfirmado || tokenRenovadoRef.current) return
    if (!pushConfigurado() || estadoPermissaoPush() !== 'granted') return
    tokenRenovadoRef.current = true
    import('../utils/pushNotificacoes')
      .then(({ solicitarPermissaoPush }) => solicitarPermissaoPush(uid))
      .then((r) => {
        if (r.sucesso && usuarioDados?.lembreteCheckinAtivo === undefined) {
          atualizarDadosPrivados(uid, { lembreteCheckinAtivo: true }).catch(() => {})
        }
      })
      .catch(() => {})
  }, [uid, emailConfirmado, usuarioDados?.lembreteCheckinAtivo])

  useEffect(() => {
    if (!uid || !emailConfirmado || !pushConfigurado()) return
    // Já concedida ou negada no navegador: nada a oferecer aqui
    // (negada só se resolve nos ajustes do aparelho; o Perfil orienta).
    const permissao = estadoPermissaoPush()
    if (permissao === 'granted' || permissao === 'denied') return
    const oferta = lerOferta(uid)
    if (oferta === 'aceito' || oferta === 'recusado') return
    // Orientação de instalar já mostrada e continua sem instalar:
    // não repete. Instalou depois → oferta de verdade volta.
    if (oferta === 'instalacao' && iosSemInstalar) return

    let cancelado = false
    let timer = null
    let esperas = 0
    const tentarMostrar = () => {
      if (cancelado) return
      // Não empilha com o tutorial de primeiro acesso: espera ele ser
      // visto e só então oferece. "Visto" vale pela flag da CONTA
      // (tutorialVisto no documento — quem viu em outro aparelho ou
      // antes do marcador local existir nunca grava a flag local, e
      // esperar só por ela travava o pop-up para sempre) OU pelo
      // marcador local deste aparelho. Teto de espera: se nada
      // confirmar em ~10s, mostra mesmo assim (o tutorial tem z-index
      // maior e ficaria por cima; travar a oferta é pior).
      let tutorialVisto = usuarioDados?.tutorialVisto === true
      if (!tutorialVisto) {
        try {
          tutorialVisto = localStorage.getItem(chaveTutorial(uid)) === '1'
        } catch {
          tutorialVisto = true
        }
      }
      if (!tutorialVisto && esperas < 5) {
        esperas += 1
        timer = setTimeout(tentarMostrar, 2000)
        return
      }
      timer = setTimeout(() => {
        if (!cancelado) setVisivel(true)
      }, 1200)
    }
    tentarMostrar()
    return () => {
      cancelado = true
      if (timer) clearTimeout(timer)
    }
  }, [uid, emailConfirmado, iosSemInstalar, usuarioDados?.tutorialVisto])

  if (!visivel || !uid) return null

  const fechar = () => setVisivel(false)

  const handleAgoraNao = () => {
    gravarOferta(uid, iosSemInstalar ? 'instalacao' : 'recusado')
    fechar()
  }

  const handleAtivar = async () => {
    if (ativando) return
    setAtivando(true)
    try {
      const { solicitarPermissaoPush } = await import('../utils/pushNotificacoes')
      const resultado = await solicitarPermissaoPush(uid)
      if (resultado.sucesso) {
        gravarOferta(uid, 'aceito')
        await atualizarDadosPrivados(uid, { lembreteCheckinAtivo: true }).catch(() => {})
        toast.showToast('Lembrete de treino ativado! 💪', 'success')
        fechar()
      } else {
        // Negou no diálogo do navegador ou algo falhou: registra a
        // recusa para não insistir; o Perfil permite tentar de novo.
        gravarOferta(uid, 'recusado')
        toast.showToast(resultado.motivo || 'Não foi possível ativar o lembrete.', 'error')
        fechar()
      }
    } catch (err) {
      // Falha ao carregar o módulo de push (ex.: sem rede): não grava
      // recusa (a oferta pode voltar) e mantém o modal aberto.
      console.error('Erro ao ativar o lembrete de treino:', err)
      toast.showToast('Não foi possível ativar o lembrete agora. Verifique sua conexão e tente novamente.', 'error')
    } finally {
      setAtivando(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70 fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Lembrete de treino"
        className="bg-cardBg border border-gray-800 rounded-2xl w-full max-w-sm p-5 space-y-4"
      >
        <div className="text-center space-y-2">
          <div className="text-4xl" aria-hidden="true">🔔</div>
          <h2 className="font-black text-lg text-white">Lembrete de treino</h2>
          {iosSemInstalar ? (
            <p className="text-sm text-gray-400 leading-relaxed">
              O Gym Wars pode te avisar no celular antes do seu horário de
              treino para você não perder o streak. No iPhone, isso só
              funciona com o app na tela inicial: toque em{' '}
              <strong className="text-gray-200">Compartilhar</strong> e depois em{' '}
              <strong className="text-gray-200">"Adicionar à Tela de Início"</strong>.
              Depois é só abrir pelo ícone e ativar o lembrete no Perfil.
            </p>
          ) : (
            <p className="text-sm text-gray-400 leading-relaxed">
              Quer um aviso no celular antes do seu horário de treino?
              Conforme você faz check-in, o app aprende seu horário típico
              e te lembra 30 a 60 minutos antes — só nos dias que você
              costuma treinar e só se ainda não tiver feito check-in.
            </p>
          )}
        </div>
        <div className="space-y-2">
          {!iosSemInstalar && (
            <button
              type="button"
              onClick={handleAtivar}
              disabled={ativando}
              className="w-full bg-brand text-black font-bold p-3 rounded-lg hover:opacity-90 disabled:opacity-50 transition-all text-sm"
            >
              {ativando ? 'Ativando...' : 'Ativar lembrete'}
            </button>
          )}
          <button
            type="button"
            onClick={handleAgoraNao}
            className="w-full text-gray-400 font-medium p-2 rounded-lg hover:text-white transition-all text-xs"
          >
            Agora não
          </button>
        </div>
      </div>
    </div>
  )
}
