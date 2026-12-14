import React, { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X, Check } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  PASSOS_TUTORIAL,
  deveMostrarTutorial,
  marcarTutorialVisto,
  marcarTutorialVistoLocal,
  tutorialVistoLocal,
} from '../utils/tutorial'

// Tutorial de primeiro acesso do Gym Wars (onboarding curto, 5 passos).
//
// Uso automático (primeiro login) — basta montar no App, sem props:
//   <Tutorial />
// O componente se exibe sozinho quando o usuário logado ainda não viu
// o tutorial (flag `tutorialVisto` no documento do usuário) e some
// para sempre depois de concluir ou pular.
//
// Uso "rever" (botão "Como funciona" no Perfil):
//   const [mostrarTutorial, setMostrarTutorial] = useState(false)
//   <Tutorial aberto={mostrarTutorial} onFechar={() => setMostrarTutorial(false)} />
// Com `aberto={true}` o tutorial abre mesmo para quem já viu; com
// `aberto={false}` ele nunca abre. `onFechar` é chamado ao concluir,
// pular ou fechar.
//
// Montagem (a cargo do coordenador — ver NOTA DE INTEGRAÇÃO no
// relatório): renderizar <Tutorial /> dentro do return do App.jsx,
// logo após o <main>, junto ao BottomNav — fora do <main> para o
// modal cobrir a tela toda.
export default function Tutorial({ aberto, onFechar }) {
  const { user, usuarioDados, atualizarUsuario } = useAuth()
  const [passoAtual, setPassoAtual] = useState(0)
  const [encerrado, setEncerrado] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const tentouPersistirRef = useRef(false)

  // Rever pelo Perfil monta o componente de novo (condicional), então
  // o passo já nasce no primeiro a cada abertura manual.

  // Se a pessoa já concluiu/pulou neste aparelho mas a escrita na
  // conta falhou na época (marcador local presente, flag ausente),
  // tenta gravar na conta de novo, em silêncio, uma vez por montagem.
  // Assim o "uma vez só" vale também nos outros aparelhos.
  useEffect(() => {
    if (aberto !== undefined) return
    if (!user?.uid || !usuarioDados) return
    if (usuarioDados.tutorialVisto === true) return
    if (!tutorialVistoLocal(user.uid)) return
    if (tentouPersistirRef.current) return
    tentouPersistirRef.current = true
    marcarTutorialVisto(user.uid)
  }, [aberto, user?.uid, usuarioDados])

  // Modo controlado (`aberto` definido) ou automático (primeiro acesso).
  const deveExibir =
    aberto !== undefined
      ? aberto === true
      : deveMostrarTutorial(usuarioDados, user?.uid) && !encerrado

  if (!user || !usuarioDados || !deveExibir) return null

  const totalPassos = PASSOS_TUTORIAL.length
  const passo = PASSOS_TUTORIAL[passoAtual]
  const ehUltimo = passoAtual === totalPassos - 1
  const ehPrimeiro = passoAtual === 0
  const IconePasso = passo.Icone

  // Concluir ou pular marca como visto para o tutorial nunca mais
  // aparecer sozinho: marcador local na hora (reserva neste aparelho)
  // + flag `tutorialVisto` na conta (vale em qualquer aparelho). Se a
  // escrita na conta falhar, tenta direto no Firestore; se ainda
  // falhar, o marcador local segura neste aparelho e a próxima
  // montagem tenta de novo (efeito acima).
  const encerrar = async () => {
    if (salvando) return
    setSalvando(true)
    marcarTutorialVistoLocal(user.uid)
    let persistiu = false
    if (atualizarUsuario) {
      const res = await atualizarUsuario({ tutorialVisto: true })
      persistiu = res?.sucesso === true
    }
    if (!persistiu) {
      await marcarTutorialVisto(user.uid)
    }
    setSalvando(false)
    setEncerrado(true)
    if (onFechar) onFechar()
  }

  const irPara = (indice) => {
    if (indice >= 0 && indice < totalPassos) setPassoAtual(indice)
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70 fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Como funciona o Gym Wars"
    >
      <div className="w-full max-w-sm bg-cardBg border border-gray-800 rounded-2xl shadow-2xl shadow-black/60 overflow-hidden">
        {/* Topo: contador + pular */}
        <div className="flex items-center justify-between px-4 pt-4">
          <span className="text-[11px] font-bold text-gray-400">
            Passo {passoAtual + 1} de {totalPassos}
          </span>
          <button
            type="button"
            onClick={encerrar}
            disabled={salvando}
            aria-label="Pular tutorial"
            className="flex items-center gap-1 text-xs font-bold text-gray-400 hover:text-white px-2 py-1 rounded-lg disabled:opacity-50"
          >
            Pular <X className="w-4 h-4" />
          </button>
        </div>

        {/* Conteúdo do passo */}
        <div className="px-6 pt-4 pb-2 text-center space-y-3">
          <span className="mx-auto w-16 h-16 rounded-2xl bg-brand/10 border border-brand/40 flex items-center justify-center">
            <IconePasso className="w-8 h-8 text-brand" />
          </span>
          <h2 className="font-bold text-lg text-white leading-snug">{passo.titulo}</h2>
          <p className="text-sm text-gray-400 leading-relaxed">{passo.texto}</p>
          <p className="inline-block text-xs font-bold text-brand bg-brand/10 border border-brand/30 rounded-full px-3 py-1">
            {passo.destaque}
          </p>
        </div>

        {/* Bolinhas de progresso */}
        <div className="flex items-center justify-center gap-2 pt-4 pb-2">
          {PASSOS_TUTORIAL.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => irPara(i)}
              aria-label={`Ir para o passo ${i + 1}: ${p.titulo}`}
              className={`h-2 rounded-full transition-all ${
                i === passoAtual ? 'w-6 bg-brand' : 'w-2 bg-gray-700 hover:bg-gray-500'
              }`}
            />
          ))}
        </div>

        {/* Navegação */}
        <div className="flex items-center gap-2 p-4">
          <button
            type="button"
            onClick={() => irPara(passoAtual - 1)}
            disabled={ehPrimeiro}
            className="flex items-center gap-1 bg-gray-900 border border-gray-800 text-gray-200 font-bold text-sm px-4 py-3 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed hover:border-gray-600"
          >
            <ChevronLeft className="w-4 h-4" /> Voltar
          </button>
          {ehUltimo ? (
            <button
              type="button"
              onClick={encerrar}
              disabled={salvando}
              className="flex-1 flex items-center justify-center gap-2 bg-brand text-black font-bold text-sm px-4 py-3 rounded-xl hover:opacity-90 disabled:opacity-50"
            >
              <Check className="w-4 h-4" /> Começar a treinar!
            </button>
          ) : (
            <button
              type="button"
              onClick={() => irPara(passoAtual + 1)}
              className="flex-1 flex items-center justify-center gap-2 bg-brand text-black font-bold text-sm px-4 py-3 rounded-xl hover:opacity-90"
            >
              Próximo <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
