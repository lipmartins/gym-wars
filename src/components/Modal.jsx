import React from 'react'
import { useTravarRolagemFundo } from '../hooks/useTravarRolagemFundo'

export default function Modal({ open, onClose, title, children }) {
  // Trava a rolagem da página de fundo enquanto o modal está aberto.
  useTravarRolagemFundo(open)
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm"></div>
      <div
        className="relative bg-cardBg border border-gray-800 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-4 max-h-[85vh] max-h-[85dvh] overflow-y-auto overscroll-contain fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-bold text-brand text-base">{title}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-white p-1">
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
