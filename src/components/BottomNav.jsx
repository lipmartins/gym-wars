import React from 'react'

export default function BottomNav({ abaAtiva, onNavigate }) {
  const abas = [
    { id: 'home', label: 'Início', icon: 'fa-house' },
    { id: 'treinos', label: 'Treinos', icon: 'fa-dumbbell' },
    { id: 'ranking', label: 'Ranking', icon: 'fa-trophy' },
    { id: 'perfil', label: 'Perfil', icon: 'fa-user' },
  ]

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-[#161b22] border-t border-gray-800 py-2 px-4 flex justify-around items-center z-50">
      {abas.map((aba) => {
        const isActive = abaAtiva === aba.id
        return (
          <button
            key={aba.id}
            type="button"
            onClick={() => onNavigate && onNavigate(aba.id)}
            className={`flex flex-col items-center gap-1 text-xs transition-colors ${
              isActive ? 'text-brand font-bold' : 'text-gray-400 hover:text-white'
            }`}
          >
            <i className={`fa-solid ${aba.icon} text-base`}></i>
            <span>{aba.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
