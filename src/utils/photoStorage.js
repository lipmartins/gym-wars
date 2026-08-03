import { supabase } from '../lib/supabase'

// Função auxiliar para converter arquivo em Base64 (texto)
const converterParaBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = () => resolve(reader.result)
    reader.onerror = (error) => reject(error)
  })
}

export async function uploadFotoUsuario(uid, file, tipo = 'avatar') {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
  const ts = Date.now()
  const path = `usuarios/${uid}/${tipo}/${ts}.${ext}`

  // 1. TENTA PRIMEIRO O SUPABASE STORAGE
  try {
    const { error: supabaseError } = await supabase.storage
      .from('avatars') // Certifique-se de criar este bucket no Supabase
      .upload(path, file, { cacheControl: '3600', upsert: true })

    if (!supabaseError) {
      const { data: publicURLData } = supabase.storage
        .from('avatars')
        .getPublicUrl(path)

      if (publicURLData?.publicUrl) {
        console.log('Sucesso: Foto salva no Supabase Storage!')
        return publicURLData.publicUrl
      }
    } else {
      console.warn('Aviso: Supabase Storage falhou, ativando fallback em Base64...', supabaseError.message)
    }
  } catch (supErr) {
    console.warn('Erro na tentativa do Supabase, ativando fallback em Base64:', supErr)
  }

  // 2. FALLBACK: SE O SUPABASE FALHAR, CONVERTE EM BASE64 PARA SALVAR NO FIREBASE
  try {
    console.log('Convertendo imagem para Base64 para salvar no Firestore...')
    const base64String = await converterParaBase64(file)
    return base64String // Essa string será salva diretamente no campo `photoURL` do Firestore
  } catch (base64Err) {
    console.error('Erro ao converter imagem para Base64:', base64Err)
    throw new Error('Não foi possível processar a imagem nem pelo Supabase nem em Base64.')
  }
}
