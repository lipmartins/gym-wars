import React from 'react'
import { useAuth } from '../context/AuthContext'
import { calcularProgressoRPG } from '../utils/rpg'

export default function Header({ onNavigate }) {
  const { usuarioDados, logout } = useAuth()
  const rpg = calcularProgressoRPG(usuarioDados?.xp || 0)

  // Garante a exibição do nome correto
  const nomeExibicao = usuarioDados?.nickname || usuarioDados?.nome || 'Atleta'

  return (
    <header className="p-4 bg-cardBg border-b border-gray-800 flex justify-between items-center sticky top-0 z-50">
      <button onClick={() => onNavigate('home')} className="flex items-center gap-2 cursor-pointer">
        <i className="fa-solid fa-shield-halved text-brand text-2xl"></i>
        <h1 className="font-black text-xl italic tracking-wider">
          GYM<span className="text-brand">RPG</span>
        </h1>
      </button>
      {usuarioDados && (
        <div className="flex items-center gap-3">
          <div className="text-xs text-gray-400 flex items-center gap-2">
            <b className="text-white">@{nomeExibicao}</b>
            <span className="text-brand font-bold">Lvl {rpg.nivel}</span>
          </div>
          <button
            onClick={logout}
            className="text-xs bg-red-500/20 text-red-400 px-2.5 py-1 rounded hover:bg-red-500/30 transition-colors"
            title="Sair"
          >
            <i className="fa-solid fa-power-off"></i>
          </button>
        </div>
      )}
    </header>
  )
}
