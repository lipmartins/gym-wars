import React, { useState } from 'react'

export default function Avatar({ photoURL, nome, size = 'md' }) {
  const sizeClasses = {
    sm: 'w-10 h-10 text-sm',
    md: 'w-14 h-14 text-base',
    lg: 'w-24 h-24 text-2xl',
  }

  const dimensionClass = sizeClasses[size] || sizeClasses.md
  const inicial = nome ? nome.charAt(0).toUpperCase() : '?'

  // Se a foto salva falhar ao carregar, volta a exibir a inicial
  // em vez de deixar o círculo em branco. Guardar a URL que falhou
  // (em vez de um booleano) faz uma foto nova voltar a ser exibida.
  const [urlComErro, setUrlComErro] = useState(null)

  const temFotoValida = photoURL && typeof photoURL === 'string' && photoURL.trim() !== '' && photoURL !== urlComErro

  return (
    <div className={`${dimensionClass} rounded-full overflow-hidden border-2 border-brand bg-gray-800 flex items-center justify-center relative shadow-md shrink-0`}>
      {temFotoValida ? (
        <img
          src={photoURL}
          alt={nome || 'Avatar'}
          className="w-full h-full object-cover"
          onError={() => setUrlComErro(photoURL)}
        />
      ) : (
        <span className="font-bold text-brand">{inicial}</span>
      )}
    </div>
  )
}
