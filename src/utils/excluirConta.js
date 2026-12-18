// Exclusão da própria conta (LGPD), em três passos:
//  1. reautenticação (senha ou Google, conforme o método de login) —
//     o servidor exige auth_time recente;
//  2. POST /api/excluir-conta apaga/anonimiza todos os dados no
//     Firestore (Admin SDK; o cliente sozinho não alcança tudo);
//  3. deleteUser apaga a conta no Firebase Auth.
// Se o passo 3 falhar, repetir o fluxo é seguro: o passo 2 é
// idempotente e a conta de login continua existindo até o fim.
import {
  EmailAuthProvider,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth'
import { auth, googleProvider } from '../firebase'
import { limparCacheAbertura } from './cacheAbertura'

// Método de login da conta atual: 'google.com', 'password' ou outro.
export function metodoLoginAtual() {
  const user = auth.currentUser
  if (!user) return null
  const provedores = (user.providerData || []).map((p) => p.providerId)
  if (provedores.includes('google.com')) return 'google.com'
  if (provedores.includes('password')) return 'password'
  return provedores[0] || null
}

function erroAmigavel(err) {
  const codigo = err?.code || ''
  if (codigo === 'auth/wrong-password' || codigo === 'auth/invalid-credential') {
    return 'Senha incorreta. Confira e tente de novo.'
  }
  if (codigo === 'auth/popup-closed-by-user' || codigo === 'auth/cancelled-popup-request') {
    return 'A confirmação com o Google foi fechada antes de concluir.'
  }
  if (codigo === 'auth/too-many-requests') {
    return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
  }
  if (codigo === 'auth/network-request-failed') {
    return 'Sem conexão. Verifique a internet e tente de novo.'
  }
  return err?.message || 'Não foi possível excluir a conta agora. Tente novamente.'
}

// senha: obrigatória só para contas e-mail/senha.
export async function excluirMinhaConta({ senha } = {}) {
  const user = auth.currentUser
  if (!user) return { sucesso: false, erro: 'Você precisa estar logado para excluir a conta.' }
  const uid = user.uid
  try {
    // 1) Reautenticação conforme o método de login.
    const metodo = metodoLoginAtual()
    if (metodo === 'google.com') {
      await reauthenticateWithPopup(user, googleProvider)
    } else if (metodo === 'password') {
      if (!senha) return { sucesso: false, erro: 'Digite sua senha para confirmar.' }
      const credencial = EmailAuthProvider.credential(user.email, senha)
      await reauthenticateWithCredential(user, credencial)
    } else {
      return {
        sucesso: false,
        erro: 'Não foi possível confirmar sua identidade neste método de login. Escreva para gymwars.app@gmail.com para pedir a exclusão.',
      }
    }

    // 2) Servidor apaga os dados (token fresco, pós-reautenticação).
    const idToken = await user.getIdToken(true)
    const resposta = await fetch('/api/excluir-conta', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    })
    const dados = await resposta.json().catch(() => null)
    if (!resposta.ok || !dados?.ok) {
      return { sucesso: false, erro: dados?.erro || 'Não foi possível concluir a exclusão agora. Tente novamente.' }
    }

    // 3) Conta de login (Firebase Auth).
    await deleteUser(user)

    // Limpeza local: cache de abertura e flags por uid neste aparelho.
    limparCacheAbertura()
    try {
      window.localStorage.removeItem(`gymwars:tutorialVisto:${uid}`)
      window.localStorage.removeItem(`gymwars:lembreteCheckinOferta:v2:${uid}`)
      window.sessionStorage.setItem('gymwars_logout_explicito', '1')
    } catch {
      // Sem storage local: nada a limpar.
    }
    return { sucesso: true }
  } catch (err) {
    console.error('Erro ao excluir conta:', err)
    return { sucesso: false, erro: erroAmigavel(err) }
  }
}
