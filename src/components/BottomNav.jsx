import React from 'react';

const NAV_ITEMS = [
  { id: 'home', label: 'Painel', icon: 'fa-house' },
  { id: 'perfil', label: 'Perfil', icon: 'fa-user' },
  { id: 'metas', label: 'Evolução', icon: 'fa-bullseye' },
  { id: 'treino', label: 'Treino', icon: 'fa-clipboard-list' },
  { id: 'amigos', label: 'Amigos', icon: 'fa-user-group' },
  { id: 'grupos', label: 'Clãs', icon: 'fa-shield-cat' },
  { id: 'assistente', label: 'Assistente', icon: 'fa-wand-magic-sparkles' }, // Aba do Assistente de IA
];

export default function BottomNav({ current, onNavigate }) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-cardBg border-t border-gray-800 flex justify-around p-2 z-50 text-[10px]">
      {NAV_ITEMS.map((item) => {
        const active = current === item.id;
        return (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={`flex flex-col items-center gap-1 px-1 transition-colors cursor-pointer ${
              active ? 'text-brand' : 'text-gray-400 hover:text-white'
            }`}
          >
            <i className={`fa-solid ${item.icon} text-base`}></i>
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
