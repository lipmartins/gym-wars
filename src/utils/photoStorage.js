// firebase/storage entra por import dinâmico dentro do upload:
// quem só abre o app não baixa/parseia o SDK de Storage.
import app from '../firebase'

/**
 * Redimensiona e comprime uma imagem no navegador antes do upload/conversão
 * @param {File} file 
 * @param {number} maxDimension Largura/Altura máxima em pixels
 * @param {number} quality Qualidade do JPEG (0.1 a 1.0)
 * @returns {Promise<Blob>}
 */
async function comprimirImagem(file, maxDimension = 800, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = (event) => {
      const img = new Image()
      img.src = event.target.result
      img.onload = () => {
        let width = img.width
        let height = img.height

        if (width > height) {
          if (width > maxDimension) {
            height = Math.round((height * maxDimension) / width)
            width = maxDimension
          }
        } else {
          if (height > maxDimension) {
            width = Math.round((width * maxDimension) / height)
            height = maxDimension
          }
        }

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, width, height)

        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob)
            } else {
              reject(new Error('Falha ao comprimir imagem no canvas.'))
            }
          },
          'image/jpeg',
          quality
        )
      }
      img.onerror = () => reject(new Error('Não foi possível ler esta imagem. Tente outra foto.'))
    }
    reader.onerror = (err) => reject(err)
  })
}

/**
 * Converte um Blob ou File para Base64
 * @param {Blob|File} blob 
 * @returns {Promise<string>}
 */
const converterParaBase64 = (blob) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(blob)
    reader.onload = () => resolve(reader.result)
    reader.onerror = (error) => reject(error)
  })
}

/**
 * Realiza o upload da foto do usuário no Firebase Storage com fallback comprimido para Base64.
 * @param {string} uid ID do usuário
 * @param {File} file Arquivo selecionado no input
 * @param {string} tipo Categoria ('avatar', 'progresso', etc). Aceita subcaminho, ex.: 'registroId/frente'
 * @param {string} [pasta='usuarios'] Pasta raiz no Storage ('usuarios' por padrão; a evolução usa 'evolucao')
 * @returns {Promise<string>} URL pública de download ou String Base64 da imagem
 */
export async function uploadFotoUsuario(uid, file, tipo = 'avatar', pasta = 'usuarios') {
  if (!uid || !file) {
    throw new Error('Usuário (UID) e arquivo de imagem são obrigatórios.')
  }

  // Validação de tipo e tamanho ANTES de processar: o Storage só aceita
  // imagens de até 5 MB (ver storage.rules). Sem validar aqui, o usuário
  // só descobriria o erro depois de esperar o processamento.
  // HEIC/HEIF (foto padrão do iPhone): aceito e convertido para JPEG
  // pelo canvas em comprimirImagem — o canvas só exporta image/jpeg,
  // então a foto HEIC vira JPEG antes do upload. Se o navegador não
  // souber decodificar HEIC, a conversão falha e o erro amigável é
  // lançado abaixo (sem cair no fallback com o arquivo HEIC original,
  // que o Storage/Feed não exibiria).
  const TIPOS_IMAGEM_ACEITOS = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
  const TAMANHO_MAXIMO_IMAGEM = 5 * 1024 * 1024 // 5 MB
  if (!TIPOS_IMAGEM_ACEITOS.includes(file.type)) {
    throw new Error('Envie uma imagem nos formatos JPG, PNG, WebP ou HEIC.')
  }
  if (file.size > TAMANHO_MAXIMO_IMAGEM) {
    throw new Error('A imagem é muito grande. Envie uma imagem de até 5 MB.')
  }

  // 1. Redimensiona e comprime a imagem para evitar estourar o limite de 1MB do Firestore e economizar banda.
  // Tamanho por tipo (11 dez 2026): avatar e foto de check-in ficam no
  // documento público do usuário e são baixados em TODA lista (ranking,
  // amigos, feed) — a 800px/0.8 cada foto tinha 100-170 KB em base64 e
  // as telas demoravam a carregar. Avatar aparece pequeno (320px sobra);
  // check-in aparece em cartão (640px). Evolução é privada e mantém 800px.
  const TAMANHO_POR_TIPO = { avatar: [320, 0.75], checkin: [640, 0.72] }
  const [maxDim, qualidade] = TAMANHO_POR_TIPO[tipo] || [800, 0.8]
  let imagemOtimizada
  try {
    imagemOtimizada = await comprimirImagem(file, maxDim, qualidade)
  } catch (errCompress) {
    // HEIC que o navegador não decodifica: não há como aproveitar o
    // arquivo original (o app só exibe JPEG/PNG/WebP) — erro amigável
    // em pt-BR em vez de subir um arquivo que ninguém veria.
    if (file.type === 'image/heic' || file.type === 'image/heif') {
      throw new Error('Não foi possível converter sua foto HEIC para JPEG neste navegador. Tente tirar a foto em JPG (Ajustes > Câmera > Formatos > Mais Compatível) ou escolha outra imagem.')
    }
    console.warn('Aviso: Não foi possível comprimir a imagem, utilizando o arquivo original.', errCompress)
    imagemOtimizada = file
  }

  const ts = Date.now()
  const path = `${pasta}/${uid}/${tipo}/${ts}.jpg`

  // 2. Tentativa no Firebase Storage (bucket do projeto configurado em firebase.js)
  try {
    const { getStorage, ref, uploadBytes, getDownloadURL } = await import('firebase/storage')
    const storageRef = ref(getStorage(app), path)
    await uploadBytes(storageRef, imagemOtimizada, { contentType: 'image/jpeg' })
    const downloadURL = await getDownloadURL(storageRef)
    console.log('Sucesso: Foto salva no Firebase Storage!')
    return downloadURL
  } catch (storageErr) {
    console.warn('Aviso: Firebase Storage falhou. Ativando fallback Base64...', storageErr)
  }

  // 3. Fallback: Converte a imagem comprimida em Base64
  try {
    console.log('Convertendo imagem otimizada para Base64...')
    let base64String = await converterParaBase64(imagemOtimizada)
    // A regra do Firestore aceita URL de foto de até 500.000 caracteres
    // (urlValida). Foto detalhada — ou original sem compressão quando o
    // canvas falha — pode passar disso e a escrita inteira (check-in)
    // é negada. Reduz até caber com folga, igual ao prepararFotoParaChat.
    for (const [dim, q] of [[480, 0.6], [320, 0.5]]) {
      if (base64String.length <= 450000) break
      const reduzida = await comprimirImagem(imagemOtimizada, dim, q)
      base64String = await converterParaBase64(reduzida)
    }
    return base64String
  } catch (base64Err) {
    console.error('Erro ao converter imagem para Base64:', base64Err)
    throw new Error('Não foi possível processar a imagem nem via Firebase Storage nem via Base64.', { cause: base64Err })
  }
}

// Teto de foto em mensagem de chat nas regras do Firestore (B-5):
// `data:` (Base64) no máximo 50 KB por mensagem. Uma foto de check-in
// comprimida em 800px JPEG costuma ter 60–150 KB em Base64 — acima do
// teto — então, antes de compartilhar no chat, ela é reduzida até
// caber. URLs https:// (Storage) passam direto, sem tocar.
export const LIMITE_FOTO_CHAT_CHARS = 45000

// SEGURANÇA (FUNC-5, auditoria XSS 10/12/2026): URL segura para <img>.
// Só `https://` ou `data:image/` — nunca `javascript:`, `data:text/html`
// ou `data:image/svg+xml` com script embutido. O <img> moderno não
// executa `javascript:` nem script de SVG em contexto de imagem, mas a
// regra do Firestore de mensagens (fotoChatValida) aceita qualquer
// `data:` e qualquer string não-`data:` — então a validação é feita
// AQUI, na renderização, que é o que decide se algo executa. Usado no
// ChatScreen (foto do check-in) e no Avatar (foto de perfil de outro
// usuário). Nunca lança exceção.
/**
 * @param {unknown} url
 * @returns {boolean}
 */
export function ehFotoSegura(url) {
  if (!url || typeof url !== 'string') return false
  const u = url.trim()
  return u.startsWith('https://') || u.startsWith('data:image/')
}

/**
 * Prepara uma foto para ir numa mensagem de chat: se for URL https://
 * (Storage), devolve como está; se for Base64 e couber no teto,
 * devolve como está; se for Base64 grande demais, reduz (480px q0.7,
 * depois 320px q0.6) até caber; se nem assim couber, devolve null
 * (compartilhar só o texto). Nunca lança exceção.
 * @param {string|null} dataUrl URL https:// ou data:image/... Base64
 * @returns {Promise<string|null>}
 */
export async function prepararFotoParaChat(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null
  // SEGURANÇA (FUNC-5): só https:// ou data:image/ entram na mensagem —
  // qualquer outro esquema (javascript:, data:text/html, ...) é descartado
  // em vez de ser gravado no Firestore e entregue aos outros membros.
  if (!ehFotoSegura(dataUrl)) return null
  if (!dataUrl.startsWith('data:image/')) return dataUrl
  if (dataUrl.length <= LIMITE_FOTO_CHAT_CHARS) return dataUrl
  try {
    const blob = await (await fetch(dataUrl)).blob()
    for (const [maxDimension, quality] of [[480, 0.7], [320, 0.6]]) {
      const reduzida = await comprimirImagem(blob, maxDimension, quality)
      const base64 = await converterParaBase64(reduzida)
      if (base64.length <= LIMITE_FOTO_CHAT_CHARS) return base64
    }
  } catch (err) {
    console.warn('Não foi possível reduzir a foto para o chat:', err)
  }
  return null
}
