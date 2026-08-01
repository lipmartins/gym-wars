import React from 'react'

export default function Avatar({ photoURL, nome, size = 'md' }) {
  // Define os tamanhos do avatar
  const sizeClasses = {
    sm: 'w-10 h-10 text-sm',
    md: 'w-14 h-14 text-base',
    lg: 'w-24 h-24 text-2xl',
  }

  const dimensionClass = sizeClasses[size] || sizeClasses.md

  // Pega a inicial do nome caso não tenha foto
  const inicial = nome ? nome.charAt(0).toUpperCase() : '?'

  return (
    <div className={`${dimensionClass} rounded-full overflow-hidden border-2 border-brand bg-gray-800 flex items-center justify-center relative shadow-md shrink-0`}>
      {photoURL ? (
        <img
          src={photoURL}
          alt={nome || 'Avatar'}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="font-bold text-brand">{inicial}</span>
      )}
    </div>
  )
}
