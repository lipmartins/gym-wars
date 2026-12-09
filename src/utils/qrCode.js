import QRCode from 'qrcode'

/**
 * Formato do QR Code de amizade do Gym Wars.
 *
 * O QR codifica o nickname do usuário no formato:
 *   gymwars:amigo:<nickname>
 *
 * Ex.: gymwars:amigo:lip_abc1
 *
 * Na leitura, aceita-se também o nickname puro (sem o prefixo) como
 * fallback — ex. um QR gerado por outro app ou digitado à mão.
 */

// Prefixo que identifica um QR Code de amizade do Gym Wars.
export const PREFIXO_QR_AMIGO = 'gymwars:amigo:'

// Regra de nickname válido: 3 a 20 caracteres, só letras minúsculas,
// números e underscore. É a mesma regra usada na troca de nickname
// (ver src/utils/nickname.js).
export const REGEX_NICKNAME_VALIDO = /^[a-z0-9_]{3,20}$/

/**
 * Monta o conteúdo do QR Code de amizade a partir do nickname.
 * @param {string} nickname
 * @returns {string} ex.: 'gymwars:amigo:lip_abc1'
 */
export function criarConteudoQrAmigo(nickname) {
  const nick = String(nickname || '').trim().toLowerCase()
  return `${PREFIXO_QR_AMIGO}${nick}`
}

/**
 * Extrai o nickname de um texto lido de QR Code.
 * Aceita o formato `gymwars:amigo:<nickname>` ou o nickname puro.
 * @param {string} texto
 * @returns {string|null} o nickname normalizado, ou null se inválido
 */
export function extrairNicknameDoQr(texto) {
  if (!texto || typeof texto !== 'string') return null

  let candidato = texto.trim()

  if (candidato.toLowerCase().startsWith(PREFIXO_QR_AMIGO)) {
    candidato = candidato.slice(PREFIXO_QR_AMIGO.length)
  }

  // Remove um eventual '@' inicial (ex.: '@lip_abc1')
  candidato = candidato.replace(/^@/, '').trim().toLowerCase()

  if (!REGEX_NICKNAME_VALIDO.test(candidato)) return null
  return candidato
}

/**
 * Gera a imagem do QR Code como Data URL (PNG) pronta para <img src>.
 * Fundo branco com módulos pretos: é o contraste que os leitores de
 * câmera reconhecem com mais confiabilidade.
 * @param {string} conteudo - texto a codificar no QR
 * @param {number} tamanho - largura/altura em pixels
 * @returns {Promise<string>} Data URL da imagem PNG
 */
export async function gerarQrDataUrl(conteudo, tamanho = 220) {
  return await QRCode.toDataURL(conteudo, {
    width: tamanho,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#ffffff' }
  })
}
