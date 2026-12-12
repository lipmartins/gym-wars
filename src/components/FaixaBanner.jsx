// Faixa de banner equipado no topo de um cartão (Perfil, Home e
// Perfil Público).
//
// A imagem é um <img> com object-fit `contain` dentro de uma faixa
// 3:1 — ela aparece INTEIRA, sem corte e sem distorção, mesmo que o
// banner não tenha exatos 3:1 (ex.: stickman-terra, 2640x864). O fundo
// da faixa é o escuro da própria imagem, então as laterais do
// `contain` somem no fundo. Banners só de gradiente (sem imagem)
// mostram o gradiente como fundo da faixa. A faixa fica ACIMA do
// conteúdo do cartão e nunca cobre texto. Sem banner equipado, não
// renderiza nada (sem placeholder quebrado).
import React from 'react'
import { estiloFaixaBanner } from '../utils/loja'

export default function FaixaBanner({ banner }) {
  const estilo = estiloFaixaBanner(banner)
  if (!estilo) return null
  return (
    <div aria-hidden="true" style={estilo}>
      {banner.imagem ? (
        <img
          src={banner.imagem}
          alt=""
          draggable={false}
          loading="lazy" decoding="async"
          width={900}
          height={300}
          style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
        />
      ) : banner.simbolo ? (
        // Banner exclusivo de sábado: símbolo sobre o degradê.
        <span
          style={{
            position: 'absolute', right: '6%', top: '50%',
            transform: 'translateY(-50%)', fontSize: '2.5rem', lineHeight: 1,
          }}
        >
          {banner.simbolo}
        </span>
      ) : null}
    </div>
  )
}
