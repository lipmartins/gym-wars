// Instalação do app na tela inicial (PWA, sem loja de aplicativos).
//
// Android/Chrome: o navegador dispara `beforeinstallprompt`; guardamos
// o evento para o botão "Instalar aplicativo" do Perfil abrir o
// diálogo nativo de instalação quando a pessoa quiser (sem banner
// automático interrompendo o uso).
// iPhone/Safari: não existe prompt programático — a instalação é
// manual (Compartilhar → Adicionar à Tela de Início), então o botão
// mostra as instruções.
//
// Sem service worker de cache de propósito (ver index.html): o único
// SW do app é o do Firebase Messaging, e o app sempre carrega a
// versão nova da rede.

let promptGuardado = null
const ouvintes = new Set()

function avisar() {
  ouvintes.forEach((fn) => {
    try { fn() } catch { /* ouvinte quebrado não trava os outros */ }
  })
}

// Chamar uma vez na abertura do app (main.jsx).
export function capturarPromptInstalacao() {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    promptGuardado = e
    avisar()
  })
  window.addEventListener('appinstalled', () => {
    promptGuardado = null
    avisar()
  })
}

// Já está rodando como app instalado (tela inicial)?
export function jaInstalado() {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(display-mode: standalone)').matches
    || window.navigator.standalone === true
}

export function ehIOS() {
  if (typeof navigator === 'undefined') return false
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

// O botão de instalar deve aparecer? (Android com prompt pronto ou
// iPhone, onde a instalação é manual.) Some quando já instalado.
export function podeInstalar() {
  if (jaInstalado()) return false
  return Boolean(promptGuardado) || ehIOS()
}

// Assina mudanças de disponibilidade (prompt chegou / app instalado).
export function aoMudarInstalacao(fn) {
  ouvintes.add(fn)
  return () => ouvintes.delete(fn)
}

// Abre o diálogo nativo de instalação (Android). Retorna:
// { resultado: 'aceito' | 'recusado' | 'indisponivel' }
export async function instalarApp() {
  if (!promptGuardado) return { resultado: 'indisponivel' }
  const prompt = promptGuardado
  promptGuardado = null
  avisar()
  try {
    await prompt.prompt()
    const escolha = await prompt.userChoice
    return { resultado: escolha?.outcome === 'accepted' ? 'aceito' : 'recusado' }
  } catch {
    return { resultado: 'indisponivel' }
  }
}
