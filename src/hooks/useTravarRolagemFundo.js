// Trava a rolagem da página de fundo enquanto um modal está aberto.
//
// Sem isso, no iOS o gesto de rolar dentro do modal rola a página de
// trás (o modal fica parado): o body continua rolável por baixo do
// overlay fixo. Com o body travado, só o conteúdo do modal rola
// (o diálogo tem overflow-y-auto próprio).
//
// O contador permite vários modais ao mesmo tempo: a rolagem só volta
// quando o último modal fechar.
import { useEffect } from 'react'

let travasAtivas = 0
let overflowAnterior = ''

export function useTravarRolagemFundo(ativo) {
  useEffect(() => {
    if (!ativo) return undefined
    if (travasAtivas === 0) {
      overflowAnterior = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }
    travasAtivas += 1
    return () => {
      travasAtivas -= 1
      if (travasAtivas === 0) {
        document.body.style.overflow = overflowAnterior
      }
    }
  }, [ativo])
}
