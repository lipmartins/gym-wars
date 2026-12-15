import React from 'react'
import { Compass } from 'lucide-react'

// Página 404: endereço inexistente dentro do app. Mantém o visual das
// outras telas (cartão escuro, destaque verde) e oferece o caminho de
// volta — antes, qualquer caminho errado caía na tela de login sem
// explicação.
export default function NaoEncontradaScreen({ onNavigate, logado }) {
  return (
    <section className="space-y-5 fade-in">
      <div className="bg-cardBg p-6 rounded-xl border border-gray-800 text-center space-y-3">
        <Compass className="icone text-4xl text-gray-600" aria-hidden="true" />
        <h2 className="text-lg font-black text-white">Página não encontrada</h2>
        <p className="text-sm text-gray-400 leading-relaxed">
          Esse endereço não existe no Gym Wars. Confira o link ou volte
          para o início para continuar treinando.
        </p>
        <button
          type="button"
          onClick={() => onNavigate && onNavigate(logado ? 'home' : 'entrar')}
          className="bg-brand text-black font-bold px-5 py-3 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          {logado ? 'Voltar ao início' : 'Entrar no app'}
        </button>
      </div>
    </section>
  )
}
