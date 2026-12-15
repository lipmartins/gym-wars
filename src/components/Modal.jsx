import React from 'react'
import { useTravarRolagemFundo } from '../hooks/useTravarRolagemFundo'
import { X } from 'lucide-react'

export default function Modal({ open, onClose, title, children }) {
  // Trava a rolagem da página de fundo enquanto o modal está aberto.
  useTravarRolagemFundo(open)
  if (!open) return null
  // O overlay fixo é o container de rolagem (overflow-y-auto): no iOS,
  // um diálogo com overflow próprio dentro de um overlay fixo não rola
  // com o toque — a página de trás é que rola. Com o overlay rolando,
  // o diálogo (filho, sem altura máxima) acompanha o gesto.
  // O diálogo usa `m-auto` (margem automática) em vez de alinhar com
  // items-center/items-end: com o diálogo mais alto que a tela, o
  // alinhamento empurra o conteúdo para fora da área rolável e o topo
  // (ou o fim, no celular) fica inalcançável no iOS. Com `m-auto`, o
  // diálogo centraliza quando cabe e começa no topo, rolável, quando
  // é mais alto que a tela.
  return (
    <div className="fixed inset-0 z-[90] h-[100dvh] overflow-y-auto overscroll-contain rolagem-toque" onClick={onClose}>
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" aria-hidden="true"></div>
      <div className="relative min-h-full flex justify-center p-4 pb-6">
        <div
          className="relative m-auto bg-cardBg border border-gray-800 w-full sm:max-w-md rounded-2xl p-4 fade-in"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-bold text-brand text-base">{title}</h3>
            <button onClick={onClose} className="text-gray-400 hover:text-white p-1">
              <X className="icone text-lg" aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}
