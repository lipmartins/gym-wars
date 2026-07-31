import React from 'react'
import { calcularProgressoRPG } from '../utils/rpg'

export default function Avatar({ photoURL, nome, xp, size = 'md', showBadge = false }) {
  const rpg = calcularProgressoRPG(xp || 0)
  const sizes = {
    sm: 'w-8 h-8',
    md: 'w-14 h-14',
    lg: 'w-24 h-24',
  }
  const badgeSize = size === 'lg' ? 'text-[10px] px-2 py-0.5' : 'text-[9px] px-1.5 py-0.2'

  const initial = (nome || '?').charAt(0).toUpperCase()

  return (
    <div className="relative inline-block">
      {photoURL ? (
        <img src={photoURL} alt={nome} className={`${sizes[size]} rounded-full object-cover ${rpg.frameClass}`} />
      ) : (
        <div className={`${sizes[size]} rounded-full ${rpg.frameClass} bg-gray-800 flex items-center justify-center font-black text-brand`}>
          {initial}
        </div>
      )}
      {showBadge && (
        <span className={`absolute -bottom-1 -right-1 bg-brand text-black font-black ${badgeSize} rounded-full`}>
          Lvl {rpg.nivel}
        </span>
      )}
    </div>
  )
}
