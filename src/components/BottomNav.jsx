import React from 'react'

// Menu inferior no estilo do app antigo: barra lavanda clara e
// translúcida, com os 5 atalhos do vídeo (Perfil, Evolução, Treino,
// Amigos e Clãs). A aba ativa fica verde; as demais, azul-marinho.
// Telas fora do menu (Início e Ranking) continuam alcançáveis: o
// título "Gym Wars" no topo volta ao Início e o card de ranking da
// Home tem o link "Ver ranking completo".
export default function BottomNav({ abaAtiva, onNavigate }) {
  const abas = [
    { id: 'perfil', label: 'Perfil', icon: 'fa-user' },
    { id: 'evolucao', label: 'Evolução', icon: 'fa-bullseye' },
    { id: 'treinos', label: 'Treino', icon: 'fa-dumbbell' },
    { id: 'amigos', label: 'Amigos', icon: 'fa-user-group' },
    { id: 'grupos', label: 'Clãs', icon: 'fa-shield-halved' },
  ]

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-[#8f8fc0]/95 backdrop-blur border-t border-white/25 py-2 px-2 flex justify-around items-center z-50">
      {abas.map((aba) => {
        const isActive = abaAtiva === aba.id
        return (
          <button
            key={aba.id}
            type="button"
            onClick={() => onNavigate && onNavigate(aba.id)}
            className={`flex flex-col items-center gap-1 text-[11px] transition-colors ${
              isActive ? 'text-green-700 font-bold' : 'text-[#23234d] hover:text-black'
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
