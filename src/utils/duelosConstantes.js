// Constantes dos duelos semanais, sem Firestore.
//
// Ficam separadas de utils/duelos.js de propósito: o PopupConviteDuelo
// (montado na abertura do app) só precisa do status para montar a
// consulta e do bônus para o texto — importar daqui evita puxar o
// módulo inteiro de duelos (transações, encerramento, bônus) para o
// bundle inicial. duelos.js reexporta estas constantes.

export const BONUS_VENCEDOR_DUELO = 30

export const STATUS_DUELO = {
  PENDENTE: 'pendente',
  ACEITO: 'aceito',
  RECUSADO: 'recusado',
  ENCERRADO: 'encerrado',
  // Convite que ninguém respondeu até a semana virar: expira sozinho
  // (antes ficava 'pendente' para sempre e a tela de Amigos mostrava
  // "Duelo ativo" eternamente, travando um novo desafio).
  EXPIRADO: 'expirado',
}

// Pop-up de resultado (pedido de Filipe, 17 dez 2026): quando o duelo
// termina, os DOIS participantes veem o resultado com a comparação uma
// vez, na próxima abertura do app. Só duelos encerrados/expirados com
// resultadoEm gravado (encerramentos novos) entram — histórico antigo
// sem resultadoEm não gera pop-up retroativo. O "visto" é por usuário:
// vistoPorDesafiador / vistoPorDesafiado no documento do duelo.
export function resultadoParaMostrar(duelo, uid) {
  if (!duelo || !uid || !duelo.resultadoEm) return false
  if (duelo.status !== STATUS_DUELO.ENCERRADO && duelo.status !== STATUS_DUELO.EXPIRADO) return false
  if (duelo.desafiadorUid === uid) return !duelo.vistoPorDesafiador
  if (duelo.desafiadoUid === uid) return !duelo.vistoPorDesafiado
  return false
}
