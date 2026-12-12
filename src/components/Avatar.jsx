import React, { useState } from 'react'
import { buscarItemPorId } from '../utils/loja'
import { ehFotoSegura } from '../utils/photoStorage'

// Avatar com suporte opcional a moldura da loja (item 7).
// `frame`: item de moldura do catálogo (objeto) ou o id dele (string);
// por padrão, sem moldura. Quando equipada, um anel colorido envolve
// o avatar, na cor do item (item.cor).
export default function Avatar({ photoURL, nome, size = 'md', frame = null }) {
  const sizeClasses = {
    sm: 'w-10 h-10 text-sm',
    md: 'w-14 h-14 text-base',
    lg: 'w-24 h-24 text-2xl',
  }

  const dimensionClass = sizeClasses[size] || sizeClasses.md
  const inicial = nome ? nome.charAt(0).toUpperCase() : '?'

  // Aceita o item inteiro ou só o id; moldura inválida = sem moldura.
  const frameItem = typeof frame === 'string' ? buscarItemPorId(frame) : frame
  const corMoldura = frameItem?.tipo === 'moldura' ? frameItem.cor : null
  const estiloMoldura = corMoldura
    ? { borderColor: corMoldura, boxShadow: `0 0 12px ${corMoldura}66` }
    : undefined

  // Se a foto salva falhar ao carregar, volta a exibir a inicial
  // em vez de deixar o círculo em branco. Guardar a URL que falhou
  // (em vez de um booleano) faz uma foto nova voltar a ser exibida.
  const [urlComErro, setUrlComErro] = useState(null)

  // SEGURANÇA (FUNC-5): a regra de users/{uid}.photoURL só exige string
  // (urlValida) — qualquer usuário podia gravar `javascript:`, `data:`
  // arbitrário etc. no próprio perfil e ele chegaria ao <img> de todo
  // mundo. Só https:// ou data:image/ viram imagem; o resto mostra a
  // inicial (fotos legítimas são https do Storage/Google ou data:image/).
  const temFotoValida = ehFotoSegura(photoURL) && photoURL !== urlComErro

  return (
    <div
      className={`${dimensionClass} rounded-full overflow-hidden border-2 ${corMoldura ? '' : 'border-brand'} bg-gray-800 flex items-center justify-center relative shadow-md shrink-0`}
      style={estiloMoldura}
    >
      {temFotoValida ? (
        <img
          src={photoURL}
          alt={nome || 'Avatar'}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
          onError={() => setUrlComErro(photoURL)}
        />
      ) : (
        <span className="font-bold text-brand">{inicial}</span>
      )}
    </div>
  )
}
