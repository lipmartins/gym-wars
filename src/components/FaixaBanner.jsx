// Faixa de banner equipado no topo de um cartão (Perfil e Home).
//
// O banner aparece como uma faixa de largura total, com a proporção 3:1
// das imagens do catálogo (2736x912) — a imagem cabe inteira, sem
// estourar, sem ser cortada e sem cobrir nenhum texto do cartão.
// Sem banner equipado, não renderiza nada (sem placeholder quebrado).
import React from 'react'
import { estiloFaixaBanner } from '../utils/loja'

export default function FaixaBanner({ banner }) {
  const estilo = estiloFaixaBanner(banner)
  if (!estilo) return null
  return <div aria-hidden="true" style={estilo} />
}
