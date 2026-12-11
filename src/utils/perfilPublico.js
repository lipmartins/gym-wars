// Perfil compartilhável (Função 5): URL pública por nickname e
// compartilhamento com fallback para copiar o link.

export const URL_BASE_PERFIL = 'https://gym-wars-np98.vercel.app/perfil'

export function urlPerfilPublico(nickname) {
  const nick = (nickname || '').replace(/@/g, '').trim().toLowerCase()
  return `${URL_BASE_PERFIL}/${encodeURIComponent(nick)}`
}

// Compartilha o perfil: navigator.share quando disponível, senão copia
// o link para a área de transferência. Devolve { sucesso, modo } com
// modo 'share' | 'copiado' — a tela decide o toast.
export async function compartilharPerfil(nickname) {
  const url = urlPerfilPublico(nickname)
  const titulo = `Perfil de @${nickname || 'atleta'} no Gym Wars`
  const texto = `Veja o perfil de @${nickname || 'atleta'} no Gym Wars!`
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: titulo, text: texto, url })
      return { sucesso: true, modo: 'share' }
    } catch (err) {
      // AbortError = o usuário fechou o menu de compartilhar: não é erro.
      if (err?.name === 'AbortError') return { sucesso: false, modo: null, cancelado: true }
      // Falha no share: cai para o fallback de copiar o link.
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    return { sucesso: true, modo: 'copiado' }
  } catch (err) {
    console.error('Erro ao compartilhar perfil:', err)
    return { sucesso: false, modo: null, erro: 'Não foi possível compartilhar o perfil.' }
  }
}
