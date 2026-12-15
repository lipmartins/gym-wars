import React from 'react'
import { ligaDoXpMensal } from '../utils/ligas'
import Icone from './Icone'

// Selo pequeno da liga mensal (ícone + nome + cor da liga).
// Reutilizável no Perfil, no Ranking e em qualquer outra tela.
//
// Uso:
//   <LigaBadge xpMensal={1250} />        // calcula a liga pelo XP do mês
//   <LigaBadge liga={ligaPorId('ouro')} /> // liga já resolvida
export default function LigaBadge({ liga, xpMensal, className = '' }) {
  const def = liga || ligaDoXpMensal(xpMensal ?? 0)

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap ${className}`}
      style={{
        color: def.cor,
        borderColor: `${def.cor}66`,
        backgroundColor: `${def.cor}1A`,
      }}
      title={`Liga ${def.nome}`}
    >
      <Icone nome={def.icone} /> Liga {def.nome}
    </span>
  )
}
