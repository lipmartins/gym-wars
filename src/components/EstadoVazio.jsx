import React from 'react'
import { Camera, ChartLine, MessageCircle, Shield, Store, Users } from 'lucide-react'

// Estado vazio padrão do Gym Wars (mesmo visual do ranking sem amigos,
// que foi o exemplo aprovado): ícone, título curto, explicação do que
// vai aparecer ali e, quando fizer sentido, um botão para o fluxo que
// já existe. Use só depois de confirmar que os dados terminaram de
// carregar — carregando e vazio de verdade são coisas diferentes.
//
// <EstadoVazio
//   icone="shield"
//   titulo="Você ainda não participa de nenhum clã."
//   texto="Crie o seu ou peça um convite..."
//   acaoLabel="Criar meu clã"
//   onAcao={...}
// />
// `simples` tira o cartão (para dentro de modal ou de outro card).
// O mapa é enxuto de propósito: este componente entra na abertura
// (via Home), então só carrega os desenhos que os chamadores usam.
const ICONES = {
  camera: Camera,
  'chart-line': ChartLine,
  'message-circle': MessageCircle,
  shield: Shield,
  store: Store,
  users: Users,
}

export default function EstadoVazio({ icone, titulo, texto, acaoLabel, onAcao, simples = false }) {
  const Desenho = ICONES[icone]
  return (
    <div
      className={
        simples
          ? 'text-center py-4 px-2 space-y-2'
          : 'bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-2'
      }
    >
      {Desenho && <Desenho className="icone text-3xl text-gray-600 block mx-auto" aria-hidden="true" />}
      <p className="text-sm text-gray-400 font-bold">{titulo}</p>
      {texto && <p className="text-xs text-gray-500">{texto}</p>}
      {acaoLabel && onAcao && (
        <button
          type="button"
          onClick={onAcao}
          className="mt-1 bg-brand text-black text-xs font-bold px-4 py-2.5 min-h-[44px] rounded-xl hover:opacity-90"
        >
          {acaoLabel}
        </button>
      )}
    </div>
  )
}
