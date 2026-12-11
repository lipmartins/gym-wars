// Limite de erro do app: sem ele, qualquer erro de renderização
// desmonta o React inteiro e a tela fica preta, sem nenhuma pista do
// que quebrou. Com ele, o erro aparece na tela (mensagem + botão de
// recarregar) em vez do preto total.
import React from 'react'

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { erro: null }
  }

  static getDerivedStateFromError(erro) {
    return { erro }
  }

  componentDidCatch(erro, info) {
    console.error('Gym Wars — erro de renderização:', erro, info)
  }

  render() {
    const { erro } = this.state
    if (!erro) return this.props.children
    return (
      <div className="min-h-screen bg-[#0D0E15] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-cardBg border border-gray-800 rounded-2xl p-5 space-y-4 text-center">
          <p className="font-bold text-lg">Algo deu errado</p>
          <p className="text-sm text-gray-400">
            O app encontrou um erro e não conseguiu mostrar esta tela. Anote a mensagem abaixo e avise o suporte.
          </p>
          <p className="text-xs text-left text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2 break-words">
            {erro?.message || String(erro)}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full bg-brand text-black font-bold px-3 py-3 min-h-[44px] rounded-lg text-sm hover:opacity-90"
          >
            Recarregar o app
          </button>
        </div>
      </div>
    )
  }
}
