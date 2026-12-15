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
}
