import React from 'react'
import { Dumbbell, House, ShoppingBag, Trophy, User, Users } from 'lucide-react'

// Menu inferior: Início (onde fica o check-in diário) + Perfil, Loja,
// Treino, Ranking e Amigos. A Evolução saiu do menu em 17 dez 2026
// (pedido de Filipe: Loja mais visível) e virou aba dentro do Treino;
// no mesmo dia os Clãs também saíram daqui e viraram aba dentro de
// Amigos, no lugar da antiga aba Mensagens.
// A aba Início existia antes e foi removida no layout e3f66e1, deixando
// como único caminho à Home o título "Gym Wars" no topo — que NÃO é
// fixo e some ao rolar a tela. Resultado: em telas longas como o Perfil,
// não havia nenhum caminho visível de volta à Home e o botão de
// check-in "sumia" (ele só existe na Home). A aba Início volta como
// primeiro item para a Home — e o check-in — estarem sempre a 1 toque.
export default function BottomNav({ abaAtiva, onNavigate }) {
  const abas = [
    { id: 'home', label: 'Início', icon: House },
    { id: 'perfil', label: 'Perfil', icon: User },
    { id: 'loja', label: 'Loja', icon: ShoppingBag },
    { id: 'treinos', label: 'Treino', icon: Dumbbell },
    { id: 'ranking', label: 'Ranking', icon: Trophy },
    { id: 'amigos', label: 'Amigos', icon: Users },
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
            className={`flex flex-col items-center gap-1 text-[11px] transition-colors ${
              isActive ? 'text-brand font-bold' : 'text-gray-400 hover:text-white'
            }`}
          >
            <aba.icon className="icone text-base" aria-hidden="true" />
            <span>{aba.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
