import React, { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { confirmPasswordReset, getRedirectResult, signOut } from 'firebase/auth'
import { auth } from '../firebase'
import { Eye, EyeOff, ShieldHalf } from 'lucide-react'

function traduzirErroAuth(e) {
  const code = e?.code || ''
  // ANTI-ENUMERAÇÃO (segurança): as mensagens de login/cadastro NUNCA
  // revelam se um e-mail tem conta no app. 'user-not-found' e
  // 'wrong-password' viram a mesma mensagem genérica, e
  // 'email-already-in-use' usa uma mensagem que cobre os DOIS casos sem
  // dizer qual aconteceu (M-9, 10 dez 2026): antes, a mensagem de e-mail
  // já cadastrado era diferente da do fluxo de confirmação, o que
  // permitia testar uma lista de e-mails e descobrir quais têm conta.
  // O texto promete confirmação só para e-mail novo e orienta quem já
  // tem conta a usar Entrar ou "Esqueci a senha" — sem revelar o caso.
  const map = {
    'auth/unauthorized-domain': 'Este domínio não está autorizado no Firebase. Vá em Authentication → Settings → Authorized domains.',
    'auth/invalid-email': 'E-mail inválido.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/email-already-in-use': 'Se este e-mail já tem conta, use Entrar ou Esqueci a senha. Se é novo, enviamos a confirmação — verifique a caixa de entrada e o spam.',
    'auth/weak-password': 'A senha deve ter no mínimo 8 caracteres, com pelo menos uma letra, um número e um símbolo.',
    'auth/popup-closed-by-user': 'A janela do Google foi fechada.',
    'auth/popup-blocked': 'O pop-up do Google foi bloqueado.',
    'auth/operation-not-allowed': 'Método de login não ativado no Firebase.',
    'auth/network-request-failed': 'Sem conexão com a internet.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
    'auth/expired-action-code': 'Este link de redefinição expirou. Peça um novo em "Esqueci minha senha".',
    'auth/invalid-action-code': 'Este link de redefinição é inválido ou já foi usado. Peça um novo em "Esqueci minha senha".',
    'auth/cancelled-popup-request': 'O login com Google foi interrompido. Tente novamente.',
    'auth/web-storage-unsupported': 'Este navegador não permite concluir o login com Google. Abra o app pelo ícone da tela inicial ou entre com e-mail e senha.',
    'auth/internal-error': 'Não foi possível concluir o login agora. Tente novamente em instantes.',
  }
  // Nunca mostrar a mensagem crua do Firebase (inglês, técnica) ao
  // usuário: código desconhecido vira orientação genérica em pt-BR.
  return map[code] || 'Não foi possível concluir agora. Tente novamente em instantes.'
}

// Validação de formato do e-mail no cliente: sem ela, "not-an-email"
// ia direto ao Firebase e a tela não mostrava feedback nenhum (a
// validação nativa do navegador não dispara de forma consistente).
// Só formato — não revela se o e-mail tem conta (anti-enumeração).
function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())
}

// Erros esperados do fluxo de autenticação (credencial errada, e-mail
// já cadastrado, janela do Google fechada etc.) já viram mensagem na
// tela — relogar como console.error só polui o console e mascara
// erro de verdade. Só o inesperado é registrado.
const CODIGOS_AUTH_ESPERADOS = new Set([
  'auth/invalid-credential',
  'auth/wrong-password',
  'auth/user-not-found',
  'auth/invalid-email',
  'auth/email-already-in-use',
  'auth/weak-password',
  'auth/popup-closed-by-user',
  'auth/popup-blocked',
  'auth/too-many-requests',
  'auth/network-request-failed',
  'auth/expired-action-code',
  'auth/invalid-action-code',
])
function registrarErroAuth(e) {
  if (!CODIGOS_AUTH_ESPERADOS.has(e?.code)) console.error(e)
}

export default function AuthScreen({ onResetFinalizado } = {}) {
  const { loginGoogle, loginEmail, cadastrarEmail, redefinirSenha, concluirFluxoResetSenha } = useAuth()
  const [aba, setAba] = useState('login')
  const [loading, setLoading] = useState(false)
  const [erroMsg, setErroMsg] = useState('')

  // "Esqueci minha senha": painel inline na aba Entrar.
  const [mostrarRedefinir, setMostrarRedefinir] = useState(false)
  const [emailRedefinir, setEmailRedefinir] = useState('')
  const [enviandoRedefinir, setEnviandoRedefinir] = useState(false)
  const [msgRedefinir, setMsgRedefinir] = useState({ tipo: '', texto: '' })

  // Mostrar/ocultar senha (login e cadastro).
  const [mostrarLogSenha, setMostrarLogSenha] = useState(false)
  const [mostrarRegSenha, setMostrarRegSenha] = useState(false)
  // Login (Entrar): e-mail e senha digitados. (As declarações tinham
  // sido apagadas por engano no commit abb93cf, quebrando a tela de
  // login para todo mundo deslogado: "Can't find variable: logEmail".)
  const [logEmail, setLogEmail] = useState('')
  const [logSenha, setLogSenha] = useState('')
  const [regNome, setRegNome] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regSenha, setRegSenha] = useState('')
  const [regObjetivo, setRegObjetivo] = useState('Emagrecer')

  // Link "Esqueci minha senha": abre o app com
  // ?mode=resetPassword&oobCode=... (handleCodeInApp). O código é
  // guardado e tirado da URL; o formulário de nova senha aparece no
  // lugar das abas Entrar/Criar Conta até concluir ou cancelar.
  const [codigoReset, setCodigoReset] = useState(null)
  const [novaSenha, setNovaSenha] = useState('')
  const [confirmarNovaSenha, setConfirmarNovaSenha] = useState('')
  const [salvandoNovaSenha, setSalvandoNovaSenha] = useState(false)
  const [msgReset, setMsgReset] = useState({ tipo: '', texto: '' })

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('mode') !== 'resetPassword') return
    const oobCode = params.get('oobCode')
    if (!oobCode) return
    setCodigoReset(oobCode)
    // Preserva o estado do histórico (rotas/rolagem do App).
    window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [])

  // Trata o retorno do Google após o redirecionamento da página.
  // SEGURANÇA: nenhum dado do usuário (nem o uid) é impresso no console —
  // o objeto do Firebase Auth contém tokens de sessão.
  useEffect(() => {
    getRedirectResult(auth)
      .then(() => {})
      .catch((e) => {
        registrarErroAuth(e)
        setErroMsg(traduzirErroAuth(e))
      })
  }, [])

  const handleGoogle = async () => {
    if (loading) return
    setLoading(true)
    setErroMsg('')
    try {
      await loginGoogle()
    } catch (e) {
      registrarErroAuth(e)
      setErroMsg(traduzirErroAuth(e))
    } finally {
      // O loading SEMPRE volta, mesmo com erro — antes, alguns caminhos
      // deixavam a tela travada em "Carregando..." com os botões
      // desabilitados.
      setLoading(false)
    }
  }

  const handleLogin = async (e) => {
    e?.preventDefault()
    if (loading) return
    if (!logEmail || !logSenha) {
      setErroMsg('Preencha todos os campos!')
      return
    }
    if (!emailValido(logEmail)) {
      setErroMsg('Digite um e-mail válido.')
      return
    }
    setLoading(true)
    setErroMsg('')
    try {
      await loginEmail(logEmail, logSenha)
    } catch (e) {
      registrarErroAuth(e)
      setErroMsg(traduzirErroAuth(e))
    } finally {
      setLoading(false)
    }
  }

  // "Esqueci minha senha": envia o e-mail de redefinição. O campo já
  // vem preenchido com o e-mail digitado no login, se houver.
  const abrirRedefinir = () => {
    setEmailRedefinir(logEmail)
    setMsgRedefinir({ tipo: '', texto: '' })
    setMostrarRedefinir(true)
  }

  const handleRedefinirSenha = async (e) => {
    e?.preventDefault()
    if (enviandoRedefinir) return
    if (!emailRedefinir.trim()) {
      setMsgRedefinir({ tipo: 'erro', texto: 'Digite seu e-mail.' })
      return
    }
    if (!emailValido(emailRedefinir)) {
      setMsgRedefinir({ tipo: 'erro', texto: 'Digite um e-mail válido.' })
      return
    }
    setEnviandoRedefinir(true)
    setMsgRedefinir({ tipo: '', texto: '' })
    try {
      const res = await redefinirSenha(emailRedefinir)
      if (res.sucesso) {
        setMsgRedefinir({ tipo: 'sucesso', texto: 'E-mail de redefinição enviado. Verifique sua caixa de entrada e o spam.' })
      } else {
        setMsgRedefinir({ tipo: 'erro', texto: res.erro })
      }
    } catch (e) {
      registrarErroAuth(e)
      setMsgRedefinir({ tipo: 'erro', texto: traduzirErroAuth(e) })
    } finally {
      setEnviandoRedefinir(false)
    }
  }

  // Senha forte (só no cadastro): no mínimo 8 caracteres, com pelo
  // menos uma letra, um número e um símbolo. O símbolo é exigido aqui
  // porque a política de senha do projeto Firebase também o exige — sem
  // ele, o cadastro falhava no Firebase com uma mensagem genérica em
  // inglês. O login não muda — contas antigas continuam entrando com a
  // senha que já têm.
  const senhaForte = (senha) => {
    return senha.length >= 8 && /[A-Za-z]/.test(senha) && /[0-9]/.test(senha) && /[^A-Za-z0-9]/.test(senha)
  }

  const handleCadastro = async (e) => {
    e?.preventDefault()
    if (loading) return
    if (!regNome || !regEmail || !regSenha) {
      setErroMsg('Preencha todos os campos!')
      return
    }
    if (!emailValido(regEmail)) {
      setErroMsg('Digite um e-mail válido.')
      return
    }
    if (!senhaForte(regSenha)) {
      setErroMsg('A senha deve ter no mínimo 8 caracteres, com pelo menos uma letra, um número e um símbolo.')
      return
    }
    setLoading(true)
    setErroMsg('')
    try {
      await cadastrarEmail(regNome, regEmail, regSenha, regObjetivo)
    } catch (e) {
      registrarErroAuth(e)
      setErroMsg(traduzirErroAuth(e))
    } finally {
      setLoading(false)
    }
  }

  const handleNovaSenha = async (e) => {
    e?.preventDefault()
    if (salvandoNovaSenha || !codigoReset) return
    if (!senhaForte(novaSenha)) {
      setMsgReset({ tipo: 'erro', texto: 'A senha deve ter no mínimo 8 caracteres, com pelo menos uma letra, um número e um símbolo.' })
      return
    }
    if (novaSenha !== confirmarNovaSenha) {
      setMsgReset({ tipo: 'erro', texto: 'As senhas não conferem. Digite a mesma senha nos dois campos.' })
      return
    }
    setSalvandoNovaSenha(true)
    setMsgReset({ tipo: '', texto: '' })
    try {
      await confirmPasswordReset(auth, codigoReset, novaSenha)
      // Se havia sessão ativa (link aberto logado), encerra: a senha
      // mudou e a pessoa entra de novo com a nova.
      if (auth.currentUser) await signOut(auth).catch(() => {})
      setCodigoReset(null)
      setNovaSenha('')
      setConfirmarNovaSenha('')
      setAba('login')
      setErroMsg('')
      setMsgReset({ tipo: 'sucesso', texto: 'Senha redefinida! Entre com sua nova senha.' })
      // Avisa o App que o reset terminou: ao entrar, a rota da URL
      // (destino preservado) assume normalmente. E avisa o
      // AuthContext: a exceção do fluxo de reset acabou — se a conta
      // continuar com e-mail não confirmado, a tela de bloqueio volta
      // no próximo login (a sessão foi encerrada acima).
      if (concluirFluxoResetSenha) concluirFluxoResetSenha()
      if (onResetFinalizado) onResetFinalizado()
    } catch (err) {
      registrarErroAuth(err)
      setMsgReset({ tipo: 'erro', texto: traduzirErroAuth(err) })
    } finally {
      setSalvandoNovaSenha(false)
    }
  }

  return (
    <section className="space-y-4 fade-in">
      <div className="text-center pt-6 pb-2">
        <ShieldHalf className="icone text-brand text-5xl mb-2" aria-hidden="true" />
        <h1 className="font-black text-3xl italic tracking-wider">
          GYM<span className="text-brand">RPG</span>
        </h1>
        <p className="text-xs text-gray-400 mt-1">Transforme seus treinos em uma aventura RPG</p>
      </div>

      {erroMsg && (
        <div role="alert" aria-live="polite" className="bg-red-500/10 border border-red-500/40 text-red-400 p-3 rounded-xl text-xs text-center">
          {erroMsg}
        </div>
      )}

      {msgReset.texto && !codigoReset && (
        <div role="alert" aria-live="polite" className={`p-3 rounded-xl text-xs text-center border ${msgReset.tipo === 'erro' ? 'bg-red-500/10 border-red-500/40 text-red-400' : 'bg-green-500/10 border-green-500/40 text-green-400'}`}>
          {msgReset.texto}
        </div>
      )}

      {codigoReset ? (
        <form onSubmit={handleNovaSenha} className="space-y-3 bg-cardBg p-4 rounded-xl border border-gray-800 fade-in">
          <h2 className="font-bold text-sm text-white">Criar nova senha</h2>
          <p className="text-xs text-gray-400 leading-relaxed">
            Você abriu o link de redefinição do e-mail. Digite a nova senha da sua conta.
          </p>
          <div>
            <label className="text-xs text-gray-400 block mb-1">Nova senha</label>
            <input
              type="password"
              autoComplete="new-password"
              value={novaSenha}
              onChange={(e) => setNovaSenha(e.target.value)}
              placeholder="******"
              className="w-full bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            />
            <p className="text-[11px] text-gray-500 mt-1">Mínimo de 8 caracteres, com pelo menos uma letra, um número e um símbolo.</p>
          </div>
          <div>
            <label className="text-xs text-gray-400 block mb-1">Confirmar nova senha</label>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmarNovaSenha}
              onChange={(e) => setConfirmarNovaSenha(e.target.value)}
              placeholder="******"
              className="w-full bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            />
          </div>
          {msgReset.texto && (
            <div role="alert" aria-live="polite" className={`p-3 rounded-xl text-xs text-center border ${msgReset.tipo === 'erro' ? 'bg-red-500/10 border-red-500/40 text-red-400' : 'bg-green-500/10 border-green-500/40 text-green-400'}`}>
              {msgReset.texto}
            </div>
          )}
          <button
            type="submit"
            disabled={salvandoNovaSenha}
            className="w-full bg-brand text-black font-bold p-3 rounded-lg hover:opacity-90 disabled:opacity-50 transition-all"
          >
            {salvandoNovaSenha ? 'Salvando...' : 'Salvar nova senha'}
          </button>
          <button
            type="button"
            onClick={() => {
              setCodigoReset(null); setMsgReset({ tipo: '', texto: '' })
              // Logado, cancelar volta para a rota atual do app;
              // deslogado, fica no login. Sem recarregar a página.
              // Conta bloqueada por e-mail não confirmado volta para a
              // tela de confirmação (exceção do reset encerrada).
              if (concluirFluxoResetSenha) concluirFluxoResetSenha()
              if (onResetFinalizado) onResetFinalizado()
            }}
            className="w-full text-gray-400 font-medium p-1 rounded-lg hover:text-white transition-all text-xs"
          >
            Cancelar e voltar ao login
          </button>
        </form>
      ) : (
      <>
      <div className="flex border-b border-gray-800 mb-4">
        <button
          type="button"
          onClick={() => { setAba('login'); setErroMsg(''); setMostrarRedefinir(false); setMsgRedefinir({ tipo: '', texto: '' }); }}
          className={`flex-1 pb-2 font-bold text-sm ${aba === 'login' ? 'text-brand border-b-2 border-brand' : 'text-gray-400'}`}
        >
          Entrar
        </button>
        <button
          type="button"
          onClick={() => { setAba('cadastro'); setErroMsg(''); setMostrarRedefinir(false); setMsgRedefinir({ tipo: '', texto: '' }); }}
          className={`flex-1 pb-2 font-medium text-sm ${aba === 'cadastro' ? 'text-brand border-b-2 border-brand' : 'text-gray-400'}`}
        >
          Criar Conta
        </button>
      </div>

      {aba === 'login' ? (
        <div className="space-y-3 bg-cardBg p-4 rounded-xl border border-gray-800 fade-in">
          <form onSubmit={handleLogin} noValidate className="space-y-3">
            <div>
              <label className="text-xs text-gray-400 block mb-1">E-mail</label>
              <input
                type="email"
                autoComplete="email"
                value={logEmail}
                onChange={(e) => setLogEmail(e.target.value)}
                placeholder="seu@email.com"
                className="w-full bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 block mb-1">Senha</label>
              <div className="relative">
                <input
                  type={mostrarLogSenha ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={logSenha}
                  onChange={(e) => setLogSenha(e.target.value)}
                  placeholder="******"
                  className="w-full bg-gray-900 border border-gray-700 p-3 pr-11 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
                />
                <button
                  type="button"
                  onClick={() => setMostrarLogSenha((v) => !v)}
                  aria-label={mostrarLogSenha ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={mostrarLogSenha}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
                >
                  {mostrarLogSenha ? <EyeOff className="icone" aria-hidden="true" /> : <Eye className="icone" aria-hidden="true" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-brand text-black font-bold p-3 rounded-lg hover:opacity-90 disabled:opacity-50 transition-all"
            >
              {loading ? 'Carregando...' : 'Entrar'}
            </button>
          </form>

          <button
            type="button"
            onClick={abrirRedefinir}
            className="w-full text-brand text-sm font-bold underline underline-offset-2 hover:opacity-80 transition-all"
          >
            Esqueci minha senha
          </button>

          {mostrarRedefinir && (
            <form onSubmit={handleRedefinirSenha} noValidate className="space-y-3 bg-gray-900 border border-gray-700 p-3 rounded-lg">
              <p className="text-xs text-gray-400 leading-relaxed">
                Digite seu e-mail e enviaremos um link para redefinir sua senha.
              </p>
              <div>
                <label className="text-xs text-gray-400 block mb-1">E-mail</label>
                <input
                  type="email"
                  autoComplete="email"
                  value={emailRedefinir}
                  onChange={(e) => setEmailRedefinir(e.target.value)}
                  placeholder="seu@email.com"
                  className="w-full bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
                />
              </div>
              {msgRedefinir.texto && (
                <div role="alert" aria-live="polite" className={`p-3 rounded-xl text-xs text-center border ${msgRedefinir.tipo === 'erro' ? 'bg-red-500/10 border-red-500/40 text-red-400' : 'bg-green-500/10 border-green-500/40 text-green-400'}`}>
                  {msgRedefinir.texto}
                </div>
              )}
              <button
                type="submit"
                disabled={enviandoRedefinir}
                className="w-full bg-brand text-black font-bold p-3 rounded-lg hover:opacity-90 disabled:opacity-50 transition-all text-sm"
              >
                {enviandoRedefinir ? 'Enviando...' : 'Enviar e-mail de redefinição'}
              </button>
              <button
                type="button"
                onClick={() => { setMostrarRedefinir(false); setMsgRedefinir({ tipo: '', texto: '' }); }}
                className="w-full text-gray-400 font-medium p-1 rounded-lg hover:text-white transition-all text-xs"
              >
                Voltar ao login
              </button>
            </form>
          )}
        </div>
      ) : (
        <form onSubmit={handleCadastro} noValidate className="space-y-3 bg-cardBg p-4 rounded-xl border border-gray-800 fade-in">
          <div>
            <label className="text-xs text-gray-400 block mb-1">Nome Completo</label>
            <input
              type="text"
              autoComplete="name"
              value={regNome}
              onChange={(e) => setRegNome(e.target.value)}
              placeholder="Ex: Carlos Silva"
              className="w-full bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="text-xs text-gray-400 block mb-1">E-mail</label>
            <input
              type="email"
              autoComplete="email"
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
              placeholder="seu@email.com"
              className="w-full bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="text-xs text-gray-400 block mb-1">Senha</label>
            <div className="relative">
              <input
                type={mostrarRegSenha ? 'text' : 'password'}
                autoComplete="new-password"
                value={regSenha}
                onChange={(e) => setRegSenha(e.target.value)}
                placeholder="******"
                className="w-full bg-gray-900 border border-gray-700 p-3 pr-11 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
              />
              <button
                type="button"
                onClick={() => setMostrarRegSenha((v) => !v)}
                aria-label={mostrarRegSenha ? 'Ocultar senha' : 'Mostrar senha'}
                aria-pressed={mostrarRegSenha}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
              >
                {mostrarRegSenha ? <EyeOff className="icone" aria-hidden="true" /> : <Eye className="icone" aria-hidden="true" />}
              </button>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">Mínimo de 8 caracteres, com pelo menos uma letra, um número e um símbolo.</p>
          </div>
          <div>
            <label className="text-xs text-gray-400 block mb-1">Seu Objetivo Principal</label>
            <select
              value={regObjetivo}
              onChange={(e) => setRegObjetivo(e.target.value)}
              className="w-full bg-gray-900 border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            >
              <option value="Emagrecer">Emagrecer & Queimar Gordura</option>
              <option value="Ganhar massa">Ganhar Massa Muscular</option>
              <option value="Definição">Definição Muscular</option>
              <option value="Força">Aumento de Força</option>
              <option value="Saúde">Saúde e Qualidade de Vida</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand text-black font-bold p-3 rounded-lg hover:opacity-90 disabled:opacity-50 transition-all"
          >
            {loading ? 'Criando...' : 'Criar Personagem RPG'}
          </button>
          <p className="text-[11px] text-gray-500 text-center leading-relaxed">
            Ao criar sua conta, enviaremos um e-mail de confirmação. Você só entra no app depois de confirmar seu e-mail.
          </p>
        </form>
      )}

      </>
      )}

      <div className="relative flex py-2 items-center">
        <div className="flex-grow border-t border-gray-800"></div>
        <span className="flex-shrink mx-4 text-xs text-gray-500">ou</span>
        <div className="flex-grow border-t border-gray-800"></div>
      </div>

      <button
        type="button"
        onClick={handleGoogle}
        disabled={loading}
        className="w-full bg-white text-gray-900 font-bold p-3 rounded-lg flex items-center justify-center gap-2 hover:bg-gray-100 transition-all text-sm disabled:opacity-50"
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
        </svg>
        Entrar com Google
      </button>

      <p className="text-[11px] text-gray-500 text-center leading-relaxed pt-1">
        Ao entrar ou criar sua conta, você concorda com os{' '}
        <a href="/termos" className="text-gray-300 underline hover:text-brand">
          Termos de Uso
        </a>{' '}
        e a{' '}
        <a href="/privacidade" className="text-gray-300 underline hover:text-brand">
          Política de Privacidade
        </a>
        .
      </p>
    </section>
  )
}
