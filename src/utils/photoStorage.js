import { supabase } from '../lib/supabase'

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
      img.onerror = (err) => reject(err)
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
 * Realiza o upload da foto do usuário no Supabase Storage com fallback comprimido para Base64.
 * @param {string} uid ID do usuário
 * @param {File} file Arquivo selecionado no input
 * @param {string} tipo Categoria ('avatar', 'progresso', etc)
 * @param {string} bucketNome Nome do bucket do Supabase (padrão: 'avatars')
 * @returns {Promise<string>} URL pública ou String Base64 da imagem
 */
export async function uploadFotoUsuario(uid, file, tipo = 'avatar', bucketNome = 'avatars') {
  if (!uid || !file) {
    throw new Error('Usuário (UID) e arquivo de imagem são obrigatórios.')
  }

  // 1. Redimensiona e comprime a imagem para evitar estourar o limite de 1MB do Firestore e economizar banda
  let imagemOtimizada
  try {
    imagemOtimizada = await comprimirImagem(file, 800, 0.8)
  } catch (errCompress) {
    console.warn('Aviso: Não foi possível comprimir a imagem, utilizando o arquivo original.', errCompress)
    imagemOtimizada = file
  }

  const ts = Date.now()
  const path = `usuarios/${uid}/${tipo}/${ts}.jpg`

  // 2. Tentativa no Supabase Storage
  try {
    const { error: supabaseError } = await supabase.storage
      .from(bucketNome)
      .upload(path, imagemOtimizada, { 
        cacheControl: '3600', 
        upsert: true,
        contentType: 'image/jpeg'
      })

    if (!supabaseError) {
      const { data: publicURLData } = supabase.storage
        .from(bucketNome)
        .getPublicUrl(path)

      if (publicURLData?.publicUrl) {
        console.log('Sucesso: Foto salva no Supabase Storage!')
        return publicURLData.publicUrl
      }
    } else {
      console.warn('Aviso: Supabase Storage falhou. Ativando fallback Base64...', supabaseError.message)
    }
  } catch (supErr) {
    console.warn('Erro na tentativa do Supabase, ativando fallback Base64:', supErr)
  }

  // 3. Fallback: Converte a imagem comprimida em Base64
  try {
    console.log('Convertendo imagem otimizada para Base64...')
    const base64String = await converterParaBase64(imagemOtimizada)
    return base64String
  } catch (base64Err) {
    console.error('Erro ao converter imagem para Base64:', base64Err)
    throw new Error('Não foi possível processar a imagem nem via Supabase nem via Base64.')
  }
}
