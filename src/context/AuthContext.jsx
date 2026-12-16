import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { MailCheck, Send, LogOut, CheckCircle2, Loader2, RefreshCw, WifiOff } from 'lucide-react'
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  sendEmailVerification,
  sendPasswordResetEmail,
  applyActionCode
} from 'firebase/auth'
import { doc, setDoc, getDoc, updateDoc, onSnapshot } from 'firebase/firestore'
import { auth, db, googleProvider } from '../firebase'
import { gerarNickname, currentMonthKey } from '../lib/constants'
import { migrarPerfilPrivado } from '../utils/perfilPrivado'
import { corTemaEquipado, hexParaRgbTriplo } from '../utils/loja'
import { lerRefConvite, limparRefConvite } from '../utils/refConvite'
// utils/xp, utils/pushNotificacoes e utils/convites NÃO são importados
// aqui de propósito: só são usados em ação (conceder XP, check-in),
// migração em segundo plano (tokens de push) e criação de perfil
// (resolver o convite) — entram por import dinâmico dentro dessas
// funções, fora do bundle de abertura do app.
import { deveBloquearEmailNaoConfirmado } from '../utils/verificacaoEmail'
import { sincronizarResumo } from '../utils/resumoPerfil'
import TelaAbertura from '../components/TelaAbertura'
import { lerCacheAbertura, salvarCacheAbertura, limparCacheAbertura, usuarioProvisorioDoCache } from '../utils/cacheAbertura'

const AuthContext = createContext({})

export function useAuth() {
  return useContext(AuthContext)
}

// Link de confirmação de e-mail: volta para o app depois de confirmar.
// Sem isso, o link abre a página padrão do Firebase e a pessoa precisa
// voltar manualmente ao app e tocar em "Já confirmei". Com
// handleCodeInApp, o link abre o app com o código na URL e o app aplica
// o código com applyActionCode (ver o efeito no provedor). Constante de
// módulo: identidade estável para as funções do contexto (useCallback).
const actionCodeSettings = {
  url: 'https://gym-wars-np98.vercel.app',
  handleCodeInApp: true,
}

// Campos que atualizarUsuario aceita gravar no perfil (allowlist M-12,
// ver o comentário da função). Constante de módulo: identidade estável.
const CAMPOS_ATUALIZAVEIS_PERFIL = [
  'treinoMensal',
  'treinoAtual',
  'planoAlimentar',
  'tutorialVisto',
  'photoURL',
  'nickname',
]

export function AuthProvider({ children }) {
  // Cache local de abertura: pinta a Home na hora com o último perfil
  // enquanto a sessão real restaura (ver utils/cacheAbertura.js).
  const [cacheAbertura] = useState(() => lerCacheAbertura())
  const [user, setUser] = useState(null)
  const [usuarioDados, setUsuarioDados] = useState(() => cacheAbertura?.perfil || null)
  const [loading, setLoading] = useState(true)
  // E-mail da conta de e-mail/senha que ainda não confirmou o e-mail
  // (conta nova OU antiga — a regra vale para todas). Enquanto estiver
  // preenchido, o app fica bloqueado na tela de confirmação (o App nem
  // chega a renderizar). A decisão é pura e fica em
  // utils/verificacaoEmail.js: só bloqueia provider password com
  // emailVerified=false e sem Google vinculado; anônimo nunca bloqueia.
  const [bloqueioVerificacao, setBloqueioVerificacao] = useState(null)
  // Link de redefinição de senha aberto (?mode=resetPassword&oobCode=):
  // o fluxo de nova senha precisa funcionar MESMO com a conta bloqueada
  // por e-mail não confirmado — senão quem esqueceu a senha e nunca
  // confirmou o e-mail fica sem saída. Enquanto o fluxo está ativo, a
  // tela de bloqueio não substitui o app; a AuthScreen avisa quando ele
  // termina (concluirFluxoResetSenha) e o bloqueio volta se a conta
  // continuar não confirmada.
  const [fluxoResetSenhaAtivo, setFluxoResetSenhaAtivo] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      return params.get('mode') === 'resetPassword' && Boolean(params.get('oobCode'))
    } catch {
      return false
    }
  })
  // Verdadeiro enquanto a regra de verificação está sendo checada
  // (login/cadastro). Enquanto isso o app não renderiza, para uma conta
  // não verificada nunca ver as telas principais, nem por um instante.
  const [verificandoAcesso, setVerificandoAcesso] = useState(false)
  // Falha ao carregar o perfil DEPOIS do login (rede, App Check, regras):
  // a sessão continua viva e o app mostra a tela de erro com "Tentar de
  // novo" em vez de deslogar em silêncio — deslogar fazia uma falha
  // transitória parecer "login não funciona".
  const [erroCarregamento, setErroCarregamento] = useState(false)
  // Tema equipado na Loja vira a cor de destaque do app: o efeito abaixo
  // escreve a cor do tema na variável --cor-tema-rgb (lida pelo `brand`
  // do Tailwind), então equipar o Tema Fogo deixa os verdes do app
  // vermelhos. Sem tema equipado, a variável é removida e volta o verde
  // padrão definido no :root do index.css. O onSnapshot do perfil já
  // atualiza usuarioDados quando o equipado muda, então a cor troca
  // na hora, sem recarregar.
  // Só a cor do tema equipado interessa aqui: depender do objeto
  // usuarioDados inteiro fazia o efeito rodar a cada snapshot do
  // perfil (XP, moedas, qualquer campo), mesmo sem troca de tema.
  const corTema = corTemaEquipado(usuarioDados)
  useEffect(() => {
    if (corTema) {
      document.documentElement.style.setProperty('--cor-tema-rgb', hexParaRgbTriplo(corTema))
    } else {
      document.documentElement.style.removeProperty('--cor-tema-rgb')
    }
  }, [corTema])
  // Assinatura do Firestore do perfil (para encerrar ao trocar de usuário).
  const unsubscribeFirestoreRef = useRef(null)
  // Assinatura dos dados privados do perfil (mesmo ciclo de vida).
  const unsubscribePrivadoRef = useRef(null)
  const timerPerfilAusenteRef = useRef(null)
  // Últimos snapshots do perfil público e dos dados privados, combinados
  // em usuarioDados (ver iniciarEscutaPerfil).
  const perfilPublicoRef = useRef(null)
  const perfilPrivadoRef = useRef(null)
  // Verdadeiro durante o cadastrarEmail: o listener de auth não deve
  // aplicar o bloqueio no meio do cadastro (o próprio cadastro conclui
  // o envio do e-mail e o perfil antes de liberar o listener).
  const cadastroEmAndamentoRef = useRef(false)

  // Função auxiliar para criar o perfil inicial no Firestore se não existir.
  // NUNCA sobrescreve um documento existente: se o doc já existe, só
  // preenche (com merge) os campos que faltam — p.ex. contas criadas antes
  // de xpTemporada/mesTemporada existirem. O setDoc sem merge com xp: 0
  // só acontece na criação, nunca sobre um perfil com XP acumulado.
  const criarPerfilUsuarioSeNaoExiste = useCallback(async (userAuth, dadosExtras = {}) => {
    if (!userAuth) return
    // Sessão anônima (rota pública /perfil/<nick>): não cria perfil —
    // o visitante só está vendo um perfil público, sem conta no app.
    if (userAuth.isAnonymous) return null

    const userRef = doc(db, 'users', userAuth.uid)
    const userSnap = await getDoc(userRef)

    if (!userSnap.exists()) {
      // Contas criadas por e-mail/senha nascem NÃO verificadas e exigem
      // a confirmação do e-mail para entrar no app (o perfil já nasce no
      // cadastro, antes da confirmação — é o que guarda nome, objetivo
      // e o convite `indicadoPor`). O campo exigeVerificacaoEmail é só
      // registro histórico: quem decide o bloqueio é
      // deveBloquearEmailNaoConfirmado(user), que vale também para
      // contas antigas sem o campo e nunca bloqueia Google/anônimo.
      const exigeVerificacao = deveBloquearEmailNaoConfirmado(userAuth)
      // `dadosExtras` pode trazer `objetivo` (e, por segurança, `email`):
      // os dois são dados pessoais e vão para o documento privado
      // (users/{uid}/privado/dados), nunca para o documento público.
      const extrasPublicos = { ...dadosExtras }
      delete extrasPublicos.objetivo
      delete extrasPublicos.email
      // Nome de exibição: o nickname. O `nome` nunca mais nasce como o
      // genérico "Guerreiro RPG" — sem displayName e sem nome informado,
      // o nome de exibição é o próprio nickname gerado (o campo `nome`
      // continua existindo, mas nenhuma tela o renderiza como nome).
      const nomeBase = userAuth.displayName || dadosExtras.nome || 'guerreiro'
      const nicknameGerado = gerarNickname(nomeBase, userAuth.uid)
      // Convite com recompensa (Função 4): SÓ na criação do perfil —
      // nunca no login de conta existente. O `ref` guardado em
      // localStorage é resolvido nickname→uid e gravado como
      // `indicadoPor`. Nickname inexistente ou autoindicação são
      // ignorados. O ref é limpo após o uso (ou a tentativa).
      let indicadoPor = null
      const refNick = lerRefConvite()
      if (refNick) {
        try {
          // Import dinâmico: resolver nickname→uid só acontece na
          // criação do perfil; o módulo de convites não precisa estar
          // no bundle de abertura. Falha ao carregar cai no catch
          // abaixo, igual a uma falha da consulta.
          const { resolverUidPorNickname } = await import('../utils/convites')
          const refUid = await resolverUidPorNickname(refNick)
          if (refUid && refUid !== userAuth.uid) indicadoPor = refUid
        } catch (err) {
          console.error('Erro ao resolver convite:', err)
        } finally {
          limparRefConvite()
        }
      }
      // B-16 (scan 10/12/2026): `...extrasPublicos` vem ANTES dos campos
      // fixos — antes ele vinha por último e podia sobrescrever os zeros
      // iniciais (nivel 1, xp 0, xpTemporada 0, moedas 0) com valores
      // forjados vindos de dadosExtras. Os fixos sempre vencem agora.
      const novoPerfil = {
        ...extrasPublicos,
        uid: userAuth.uid,
        nome: userAuth.displayName || dadosExtras.nome || nicknameGerado,
        nickname: nicknameGerado,
        exigeVerificacaoEmail: exigeVerificacao,
        emailVerificado: !!userAuth.emailVerified,
        nivel: 1,
        xp: 0,
        xpTemporada: 0,
        mesTemporada: currentMonthKey(),
        moedas: 0,
        // Tour de boas-vindas: nasce não visto; concluir ou pular
        // grava true e ele nunca mais aparece sozinho (Tutorial.jsx).
        tutorialVisto: false,
        dataUltimoCheckin: '',
        checkinsTotal: 0,
        streak: 0,
        criadoEm: new Date().toISOString(),
        ...(indicadoPor ? { indicadoPor } : {}),
      }
      await setDoc(userRef, novoPerfil)
      // Dados pessoais no documento privado (só o dono lê — ver regras).
      // Se esta escrita falhar, o perfil público já existe e a migração
      // no login completa o privado depois — o cadastro nunca falha aqui.
      try {
        const dadosPrivados = { objetivo: dadosExtras.objetivo || 'Emagrecer' }
        if (userAuth.email) dadosPrivados.email = userAuth.email
        await setDoc(doc(db, 'users', userAuth.uid, 'privado', 'dados'), dadosPrivados, { merge: true })
      } catch (err) {
        console.error('Erro ao criar os dados privados do perfil:', err)
      }
      return novoPerfil
    }

    // Documento existente: preencher apenas os campos que faltam.
    // Sem `nivel`: o nível é calculado do XP (calcularProgressoRPG) e o
    // campo está fora da allowlist de update das regras — gravá-lo aqui
    // negava a escrita inteira em perfis legados sem o campo.
    const dados = userSnap.data() || {}
    const faltando = {}
    const padroes = {
      xp: 0,
      xpTemporada: 0,
      mesTemporada: currentMonthKey(),
      moedas: 0,
      checkinsTotal: 0,
      streak: 0,
      dataUltimoCheckin: '',
    }
    for (const [campo, valor] of Object.entries(padroes)) {
      if (dados[campo] === undefined) faltando[campo] = valor
    }
    if (Object.keys(faltando).length > 0) {
      // Best-effort, como as migrações: se o preenchimento for negado
      // (regras) ou falhar (rede), o login segue — os campos faltantes
      // são tratados com padrões nas telas e tentados de novo no
      // próximo login. Nunca derruba a sessão.
      try {
        await setDoc(userRef, faltando, { merge: true })
      } catch (err) {
        console.error('Erro ao preencher campos faltantes do perfil:', err)
      }
    }

    // Objetivo/nome do cadastro (bug: objetivo ignorado): o listener de
    // auth pode criar o perfil ANTES de o cadastrarEmail chamar esta
    // função com os dados do formulário — nesse caso o documento já
    // existe (com o objetivo padrão 'Emagrecer' no privado) e o valor
    // escolhido no cadastro se perdia. Se dadosExtras traz objetivo,
    // ele vence e é gravado no documento privado mesmo com o perfil
    // público já existente.
    if (dadosExtras.objetivo || dadosExtras.nome) {
      try {
        if (dadosExtras.objetivo) {
          const dadosPrivados = { objetivo: dadosExtras.objetivo }
          if (userAuth.email) dadosPrivados.email = userAuth.email
          await setDoc(doc(db, 'users', userAuth.uid, 'privado', 'dados'), dadosPrivados, { merge: true })
        }
        if (dadosExtras.nome && (!dados.nome || dados.nome === dados.nickname)) {
          await setDoc(userRef, { nome: dadosExtras.nome }, { merge: true })
        }
      } catch (err) {
        console.error('Erro ao gravar objetivo/nome do cadastro:', err)
      }
    }
    // Devolve o perfil já lido: quem chama (tarefas de fundo da sessão)
    // não precisa reler o documento inteiro de novo na rede.
    return dados
  }, [])

  // Encerra as escutas do perfil no Firestore (troca de usuário / logout).
  const encerrarEscutaPerfil = useCallback(() => {
    if (unsubscribeFirestoreRef.current) {
      unsubscribeFirestoreRef.current()
      unsubscribeFirestoreRef.current = null
    }
    if (unsubscribePrivadoRef.current) {
      unsubscribePrivadoRef.current()
      unsubscribePrivadoRef.current = null
    }
    if (timerPerfilAusenteRef.current) {
      clearTimeout(timerPerfilAusenteRef.current)
      timerPerfilAusenteRef.current = null
    }
    perfilPublicoRef.current = null
    perfilPrivadoRef.current = null
  }, [])

  // Combina o perfil público com os dados privados e atualiza o estado.
  // Os dados privados vencem em caso de campo duplicado (não deveria
  // haver, depois da migração — mas durante a transição o documento
  // público ainda pode ter os campos antigos).
  // AL-11 (confirmado): `academia` e `ultimoCheckinLocalizacao` chegam
  // às telas por ESTE merge — a HomeScreen lê `usuarioDados.academia` e
  // `usuarioDados.ultimoCheckinLocalizacao` sem mudar nada, porque o
  // AuthContext já escuta users/{uid}/privado/dados e mescla aqui.
  const aplicarDadosCombinados = useCallback(() => {
    const publico = perfilPublicoRef.current
    if (!publico) return
    setUsuarioDados({ ...publico, ...(perfilPrivadoRef.current || {}) })
  }, [])

  // Escuta atualizações do perfil no Firestore em tempo real (XP, Nível, Checkin).
  const iniciarEscutaPerfil = useCallback((currentUser) => {
    const userRef = doc(db, 'users', currentUser.uid)
    encerrarEscutaPerfil()
    // Se o documento do perfil não existir (criação em segundo plano
    // falhou) ou o snapshot nunca responder, usuarioDados ficava null
    // para sempre e as telas em branco sem erro. Após a graça, cai na
    // tela de erro com "Tentar de novo".
    timerPerfilAusenteRef.current = setTimeout(() => {
      if (!perfilPublicoRef.current && !lerCacheAbertura()) setErroCarregamento(true)
    }, 10000)
    unsubscribeFirestoreRef.current = onSnapshot(
      userRef,
      (docSnap) => {
        if (docSnap.exists()) {
          clearTimeout(timerPerfilAusenteRef.current)
          timerPerfilAusenteRef.current = null
          perfilPublicoRef.current = docSnap.data()
          aplicarDadosCombinados()
          // Resumo leve para Home/Ranking (best-effort, com trava de
          // mudança dentro de sincronizarResumo): mantém resumos/{uid}
          // em dia sem escrita a cada snapshot.
          sincronizarResumo(currentUser.uid, perfilPublicoRef.current)
          salvarCacheAbertura(
            currentUser.uid,
            perfilPublicoRef.current,
            !deveBloquearEmailNaoConfirmado(currentUser)
          )
        }
      },
      (error) => {
        console.error('Erro ao escutar o perfil do usuário:', error)
        // Sem nenhum dado ainda (primeiro carregamento) e a leitura
        // falhou: mostra a tela de erro com "Tentar de novo" em vez de
        // deixar o app numa tela vazia esperando para sempre.
        if (!perfilPublicoRef.current) setErroCarregamento(true)
      }
    )
    // Escuta os dados privados (e-mail, peso, fotos antigas, objetivo)
    // em users/{uid}/privado/dados e mescla no mesmo usuarioDados, para
    // as telas não precisarem mudar. Se a leitura falhar, o app segue só
    // com os dados públicos.
    unsubscribePrivadoRef.current = onSnapshot(
      doc(db, 'users', currentUser.uid, 'privado', 'dados'),
      (docSnap) => {
        perfilPrivadoRef.current = docSnap.exists() ? docSnap.data() : {}
        aplicarDadosCombinados()
      },
      (error) => {
        console.error('Erro ao escutar os dados privados do perfil:', error)
      }
    )
  }, [encerrarEscutaPerfil, aplicarDadosCombinados])

  // Redefinição de senha ("Esqueci minha senha").
  // SEGURANÇA: o link de redefinição só vai DIRETO para o e-mail da
  // pessoa, via sendPasswordResetEmail. O app nunca gera, mostra ou
  // recebe o link — não há nenhum atalho no app para redefinir a senha
  // sem ter acesso à caixa desse e-mail. Só quem abre esse e-mail
  // consegue criar a nova senha.
  // Com actionCodeSettings (handleCodeInApp), o link do e-mail abre o
  // próprio app com ?mode=resetPassword&oobCode=... e a AuthScreen
  // mostra o formulário de nova senha (confirmPasswordReset). Links
  // antigos, sem o código na URL do app, continuam caindo na página
  // padrão do Firebase, que também redefine a senha.
  // ANTI-ENUMERAÇÃO: se o e-mail não estiver cadastrado, o Firebase
  // pode retornar auth/user-not-found — nesse caso retornamos sucesso
  // genérico de propósito, para não revelar a ninguém se aquele e-mail
  // tem conta no app ou não. Se a proteção contra enumeração estiver
  // ativa no projeto, o Firebase já aceita o envio sem erro e o
  // comportamento é o mesmo.
  const redefinirSenha = useCallback(async (email) => {
    const emailLimpo = (email || '').trim()
    if (!emailLimpo) return { sucesso: false, erro: 'Digite seu e-mail.' }
    try {
      await sendPasswordResetEmail(auth, emailLimpo, actionCodeSettings)
      return { sucesso: true }
    } catch (err) {
      console.error('Erro ao enviar e-mail de redefinição de senha:', err)
      if (err?.code === 'auth/user-not-found') {
        // E-mail não cadastrado: resposta genérica de sucesso, sem vazar
        // se a conta existe. Nenhum e-mail é enviado nesse caso.
        return { sucesso: true }
      }
      if (err?.code === 'auth/invalid-email') {
        return { sucesso: false, erro: 'E-mail inválido.' }
      }
      if (err?.code === 'auth/too-many-requests') {
        return { sucesso: false, erro: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }
      }
      return { sucesso: false, erro: 'Não foi possível enviar o e-mail. Tente novamente.' }
    }
  }, [])

  // Reenvia o e-mail de verificação para o usuário atualmente logado.
  // Usado pela tela de bloqueio. Erros genéricos de propósito
  // (anti-enumeração): a resposta nunca revela se o e-mail tem conta —
  // quem está na tela de bloqueio já está logado na própria conta.
  const reenviarEmailVerificacao = useCallback(async () => {
    const currentUser = auth.currentUser
    if (!currentUser || currentUser.isAnonymous) return { sucesso: false, erro: 'Sessão expirada. Faça login novamente.' }
    try {
      await sendEmailVerification(currentUser, actionCodeSettings)
      return { sucesso: true }
    } catch (err) {
      console.error('Erro ao reenviar e-mail de verificação:', err)
      if (err?.code === 'auth/too-many-requests') {
        return { sucesso: false, erro: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }
      }
      return { sucesso: false, erro: 'Não foi possível reenviar o e-mail. Tente novamente.' }
    }
  }, [])

  // "Já confirmei, verificar de novo": recarrega o usuário (reload) e,
  // se o e-mail foi confirmado, força um ID Token novo
  // (getIdToken(true)) para a claim email_verified valer já nas regras
  // do Firestore e nas APIs (compra de moedas/IA), sem exigir
  // logout/login. Libera o acesso e marca o perfil como verificado.
  // Conta com Google vinculado também libera aqui (deveBloquear=false),
  // mesmo com emailVerified ainda false no objeto local.
  const confirmarVerificacao = useCallback(async () => {
    const currentUser = auth.currentUser
    if (!currentUser || currentUser.isAnonymous) return { sucesso: false, erro: 'Sessão expirada. Faça login novamente.' }
    try {
      await currentUser.reload()
    } catch (err) {
      console.error('Erro ao recarregar usuário:', err)
      return { sucesso: false, erro: 'Não foi possível verificar agora. Tente novamente.' }
    }
    if (deveBloquearEmailNaoConfirmado(auth.currentUser)) {
      return { sucesso: false, erro: 'Ainda não identificamos a confirmação. Verifique sua caixa de entrada (e o spam) e tente novamente.' }
    }
    try {
      await auth.currentUser.getIdToken(true)
    } catch (err) {
      // Token novo falhou (rede): o e-mail JÁ está confirmado, então o
      // acesso é liberado mesmo assim — a claim email_verified entra no
      // próximo refresh automático do token (até ~1h). Travar a pessoa
      // aqui por causa do token seria prender conta legítima.
      console.error('Erro ao renovar o token após confirmar o e-mail:', err)
    }
    // O listener de auth não dispara de novo (não houve troca de sessão),
    // então a escuta do perfil precisa ser iniciada aqui. Criar o perfil
    // ANTES de marcar emailVerificado: se a criação no cadastro falhou
    // (conta órfã de perfil), é aqui que ele nasce — já verificado e com
    // o convite `ref` ainda guardado. Falha aqui não pode travar o botão
    // em "Verificando...": loga o erro e segue — a escuta já é iniciada
    // logo depois e o próximo login tenta de novo.
    try {
      await criarPerfilUsuarioSeNaoExiste(auth.currentUser)
    } catch (err) {
      console.error('Erro ao criar perfil ao confirmar verificação:', err)
    }
    if (auth.currentUser?.emailVerified) {
      try {
        await updateDoc(doc(db, 'users', currentUser.uid), { emailVerificado: true })
      } catch (err) {
        console.error('Erro ao marcar e-mail como verificado:', err)
      }
    }
    setBloqueioVerificacao(null)
    setErroCarregamento(false)
    iniciarEscutaPerfil(auth.currentUser)
    return { sucesso: true }
  }, [criarPerfilUsuarioSeNaoExiste, iniciarEscutaPerfil])

  // A AuthScreen avisa que o fluxo de redefinição de senha terminou
  // (concluiu ou cancelou): a tela de bloqueio volta a valer se a conta
  // continuar não confirmada. Se a redefinição encerrou a sessão
  // (signOut na AuthScreen), limpa o bloqueio já aqui para não piscar a
  // tela de confirmação antes de o listener de auth processar a saída.
  const concluirFluxoResetSenha = useCallback(() => {
    setFluxoResetSenhaAtivo(false)
    if (!auth.currentUser) {
      setBloqueioVerificacao(null)
      setUser(null)
      setUsuarioDados(null)
    }
  }, [])

  // Captura o retorno do redirecionamento do Google
  useEffect(() => {
    getRedirectResult(auth)
      .then(async (result) => {
        if (result?.user) {
          await criarPerfilUsuarioSeNaoExiste(result.user)
        }
      })
      .catch((error) => {
        console.error("Erro no retorno do redirecionamento do Google:", error)
      })
  }, [criarPerfilUsuarioSeNaoExiste])

  // Retorno do link de confirmação de e-mail: com handleCodeInApp, o
  // link abre o app com ?mode=verifyEmail&oobCode=... na URL. O código
  // precisa ser aplicado aqui com applyActionCode — sem isso, o e-mail
  // nunca seria confirmado (o link só abriria o app). Depois de aplicar,
  // a confirmação é checada e o bloqueio é liberado sozinho.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('mode') !== 'verifyEmail') return
    const oobCode = params.get('oobCode')
    if (!oobCode) return
    // Tira o código da URL para não reaplicá-lo ao recarregar a página.
    // Preserva o estado do histórico (rotas/rolagem do App).
    window.history.replaceState(window.history.state, '', window.location.pathname)
    let cancelado = false
    applyActionCode(auth, oobCode)
      .then(async () => {
        if (cancelado) return
        await confirmarVerificacao().catch(() => {})
      })
      .catch((err) => {
        console.error('Erro ao aplicar o código de confirmação de e-mail:', err)
      })
    return () => {
      cancelado = true
    }
    // Efeito de execução única na montagem do provedor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Escuta autenticação e sincroniza em tempo real com o Firestore.
  // Aplica a regra de verificação de e-mail para TODA conta de
  // e-mail/senha não confirmada (nova ou antiga):
  // - password + emailVerified=false, sem Google vinculado -> bloqueia
  //   o acesso (tela de confirmação), em qualquer rota;
  // - Google (mesmo vinculado a uma conta de senha), visitante anônimo
  //   e e-mail já confirmado -> nunca bloqueia.
  // A decisão é pura (utils/verificacaoEmail.js) e NÃO depende de ler o
  // perfil: falha de rede/regras ao carregar o perfil nunca libera uma
  // conta não confirmada (fail-closed).
  // Carrega a sessão de um usuário já autenticado: aplica a regra,
  // garante o perfil e inicia a escuta em tempo real.
  const carregarSessao = useCallback(async (currentUser, emCadastro) => {
    encerrarEscutaPerfil()
    setUser(currentUser)

    // Visitante anônimo (perfil público compartilhável): não tem
    // perfil, não cria documento e nunca é bloqueado. Sem escuta de
    // perfil — antes, a escuta de um documento inexistente/negado
    // podia derrubar o visitante na tela de erro de carregamento.
    if (currentUser.isAnonymous) {
      setBloqueioVerificacao(null)
      setUsuarioDados(null)
      setErroCarregamento(false)
      return
    }

    // Durante o cadastro quem cria o perfil (com nome/objetivo do
    // formulário), envia a confirmação e aplica o bloqueio é o
    // cadastrarEmail. Aqui só registramos o usuário; a renderização
    // segura as telas principais enquanto a decisão não sai (ver o
    // retorno do provedor).
    if (emCadastro) return

    // Candidata a bloqueio pelo objeto local: recarrega antes de
    // decidir, porque o objeto pode estar desatualizado (a pessoa
    // confirmou o e-mail em outra aba/aparelho ou vinculou o Google).
    // Se o reload falhar (sem rede), vale o objeto local: bloqueia
    // (fail-closed) e a tela de confirmação oferece verificar de
    // novo, reenviar e sair — nunca libera sem confirmar.
    if (deveBloquearEmailNaoConfirmado(currentUser)) {
      try {
        await currentUser.reload()
      } catch (err) {
        console.error('Erro ao recarregar usuário:', err)
      }
      if (deveBloquearEmailNaoConfirmado(auth.currentUser || currentUser)) {
        limparCacheAbertura()
        setBloqueioVerificacao((auth.currentUser || currentUser).email)
        setUsuarioDados(null)
        setErroCarregamento(false)
        return
      }
      // Confirmou fora daqui: renova o token para a claim
      // email_verified valer já (regras/APIs), sem exigir novo login.
      try {
        await auth.currentUser?.getIdToken(true)
      } catch (err) {
        console.error('Erro ao renovar o token após confirmar o e-mail:', err)
      }
    }

    // Caminho rápido (Google, anônimo já tratado acima, e-mail
    // confirmado ou Google vinculado): a escuta do perfil começa NA
    // HORA e a primeira pintura vem do cache persistente do aparelho,
    // sem esperar getDoc + reload() na rede. Garantir o perfil e as
    // migrações rodam em segundo plano.
    setBloqueioVerificacao(null)
    iniciarEscutaPerfil(currentUser)
    setErroCarregamento(false)
    ;(async () => {
      try {
        const perfil = (await criarPerfilUsuarioSeNaoExiste(currentUser)) || {}
        // Só marca verificado quem está verificado de verdade: conta
        // com Google vinculado e emailVerified=false entra, mas o
        // perfil não pode afirmar uma confirmação que não houve.
        if (currentUser.emailVerified && perfil.exigeVerificacaoEmail === true && !perfil.emailVerificado) {
          updateDoc(doc(db, 'users', currentUser.uid), { emailVerificado: true }).catch((err) =>
            console.error('Erro ao marcar e-mail como verificado:', err)
          )
        }
        // Migrações em segundo plano, idempotentes e sem bloquear o
        // login: tokens de push antigos para a subcoleção privada e
        // dados pessoais do documento público para o privado.
        import('../utils/pushNotificacoes')
          .then(({ migrarTokensPushAntigos }) => migrarTokensPushAntigos(currentUser.uid, perfil))
          .catch(() => {})
        migrarPerfilPrivado(currentUser.uid, perfil, currentUser.email).catch(() => {})
      } catch (err) {
        console.error('Erro nas tarefas de fundo da sessão:', err)
      }
    })()
  }, [encerrarEscutaPerfil, iniciarEscutaPerfil, criarPerfilUsuarioSeNaoExiste])

  // "Tentar de novo" da tela de erro de carregamento: recarrega a
  // sessão do usuário logado sem pedir a senha de novo. Uma tentativa
  // por vez (ref) — nunca em loop nem em paralelo.
  const recarregandoSessaoRef = useRef(false)
  const tentarCarregarSessaoNovamente = useCallback(async () => {
    const currentUser = auth.currentUser
    if (!currentUser || recarregandoSessaoRef.current) return
    recarregandoSessaoRef.current = true
    setVerificandoAcesso(true)
    try {
      await carregarSessao(currentUser, false)
    } catch (err) {
      console.error('Erro ao recarregar sessão do usuário:', err)
      setErroCarregamento(true)
    } finally {
      recarregandoSessaoRef.current = false
      setVerificandoAcesso(false)
      setLoading(false)
    }
  }, [carregarSessao])

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      // Durante o cadastro, a flag é gerenciada pelo cadastrarEmail
      // (que já a ligou antes do createUser) — o listener não mexe nela.
      const emCadastro = cadastroEmAndamentoRef.current
      try {
        if (!currentUser) {
          limparCacheAbertura()
          encerrarEscutaPerfil()
          setUser(null)
          setUsuarioDados(null)
          setBloqueioVerificacao(null)
          setErroCarregamento(false)
          return
        }

        // Quem não é candidata a bloqueio (Google, anônimo, e-mail
        // confirmado) entra pelo caminho rápido (cache primeiro): sem
        // a tela cheia de carregamento. Ela só aparece para conta de
        // senha não confirmada, enquanto o reload decide.
        if (!emCadastro && deveBloquearEmailNaoConfirmado(currentUser)) setVerificandoAcesso(true)
        await carregarSessao(currentUser, emCadastro)
      } catch (err) {
        // Falha ao criar/ler o perfil (rede, App Check, regras) NÃO
        // desloga: o login deu certo, só o carregamento falhou. A
        // sessão fica viva e a tela de erro oferece "Tentar de novo"
        // (antes, o signOut silencioso fazia parecer que a senha
        // estava errada). Durante o cadastro quem trata é o
        // cadastrarEmail, que aplica o bloqueio no fim.
        console.error('Erro ao carregar sessão do usuário:', err)
        if (!emCadastro) {
          // Fail-closed: se a conta é de senha não confirmada, a tela
          // é a de confirmação — nunca a de erro com caminho para o
          // app, e nunca o app em si.
          if (deveBloquearEmailNaoConfirmado(currentUser)) {
            setBloqueioVerificacao(currentUser.email)
            setUsuarioDados(null)
            setErroCarregamento(false)
          } else {
            setErroCarregamento(true)
          }
        }
      } finally {
        // A tela de carregamento sempre some, mesmo com erro. Durante o
        // cadastro a flag pertence ao cadastrarEmail (não mexer aqui).
        if (!emCadastro) setVerificandoAcesso(false)
        setLoading(false)
      }
    })

    return () => {
      unsubscribeAuth()
      encerrarEscutaPerfil()
    }
    // Listener de execução única: as funções usadas aqui só dependem de
    // setters e refs estáveis, então não precisam entrar nas dependências.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Voltar para o app atualiza na hora: no iPhone (PWA/Safari), a
  // conexão em tempo real do Firestore pode ficar suspensa quando o
  // app vai para segundo plano e o snapshot novo só chegava ao sair da
  // tela e voltar (remontar). Ao ficar visível de novo, a escuta do
  // perfil é reiniciada, o que força um snapshot fresco — XP, moedas,
  // metas e check-in refletem sem trocar de tela. Trava de 5s para
  // não reiniciar em rajada (focus + visibilitychange disparam juntos).
  const ultimaReescutaRef = useRef(0)
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState === 'hidden') return
      const currentUser = auth.currentUser
      if (!currentUser || currentUser.isAnonymous) return
      if (!unsubscribeFirestoreRef.current) return
      const agora = Date.now()
      if (agora - ultimaReescutaRef.current < 5000) return
      ultimaReescutaRef.current = agora
      iniciarEscutaPerfil(currentUser)
    }
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('focus', aoVoltar)
    window.addEventListener('pageshow', aoVoltar)
    return () => {
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('focus', aoVoltar)
      window.removeEventListener('pageshow', aoVoltar)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Adiciona XP ao perfil — delega para concederXp (utils/xp.js), que soma
  // com increment() em xp E xpTemporada e mantém mesTemporada.
  const adicionarXp = useCallback(async (quantidade) => {
    if (!user) return { sucesso: false, erro: 'Usuário não autenticado' }
    try {
      const { concederXp } = await import('../utils/xp')
      return await concederXp(user.uid, quantidade)
    } catch (err) {
      // Falha ao carregar o módulo (ex.: sem rede no primeiro uso):
      // mesmo contrato de retorno de concederXp, sem lançar.
      console.error('Erro ao conceder XP:', err)
      return { sucesso: false, erro: 'Erro ao conceder XP. Tente novamente.' }
    }
  }, [user])

  // Atualiza campos do perfil (usado pela TreinoScreen para salvar treino/dieta)
  //
  // M-12 (scan 10/12/2026): allowlist explícita de campos aceitos e
  // checagem de dono. Antes, qualquer objeto `dados` era aplicado com
  // updateDoc — `atualizarUsuario({ xp: 100000 })` passaria pelo código
  // (só as regras seguravam). Campos fora da lista são descartados; se
  // não sobrar nenhum campo válido, a escrita é recusada. A lista cobre
  // todos os usos atuais: TreinoScreen (treinoMensal, treinoAtual,
  // planoAlimentar), Tutorial (tutorialVisto) e PerfilScreen (photoURL,
  // nickname). XP, moedas, streak, check-ins, conquistas, amigos e
  // itens NÃO entram aqui — têm fluxos próprios com travas.
  const atualizarUsuario = useCallback(async (dados) => {
    if (!user) return { sucesso: false, erro: 'Usuário não autenticado' }
    // M-12: só o próprio usuário logado atualiza o próprio perfil.
    if (auth.currentUser?.uid !== user.uid) {
      return { sucesso: false, erro: 'Só você pode atualizar seu perfil.' }
    }
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
      return { sucesso: false, erro: 'Dados inválidos.' }
    }
    const filtrados = {}
    for (const campo of CAMPOS_ATUALIZAVEIS_PERFIL) {
      if (dados[campo] !== undefined) filtrados[campo] = dados[campo]
    }
    if (Object.keys(filtrados).length === 0) {
      return { sucesso: false, erro: 'Nenhum campo válido para salvar.' }
    }
    try {
      const userRef = doc(db, 'users', user.uid)
      await updateDoc(userRef, filtrados)
      return { sucesso: true }
    } catch (err) {
      console.error('Erro ao atualizar perfil:', err)
      return { sucesso: false, erro: 'Erro ao salvar. Tente novamente.' }
    }
  }, [user])

  // Realiza Check-in Diário com foto e blindagem de 1x ao dia.
  // Delega para executarCheckinDiario (utils/xp.js), que trava com
  // transação do Firestore: aborta se já houver check-in hoje.
  const realizarCheckinDiario = useCallback(async (urlFoto) => {
    if (!user) return { sucesso: false, erro: 'Usuário não autenticado' }
    if (!auth.currentUser) return { sucesso: false, erro: 'Sessão ainda restaurando, tente em instantes.' }

    let res
    try {
      const { executarCheckinDiario } = await import('../utils/xp')
      res = await executarCheckinDiario(user.uid, urlFoto)
    } catch (err) {
      // Falha ao carregar o módulo (ex.: sem rede no primeiro uso):
      // mesmo contrato de retorno de executarCheckinDiario, sem lançar.
      console.error('Erro ao processar o check-in:', err)
      return { sucesso: false, erro: 'Erro ao processar o check-in. Tente novamente.' }
    }
    if (res.jaFeitoHoje) {
      return { sucesso: false, erro: 'Você já realizou o check-in hoje! Apenas 1 por dia.' }
    }
    return res
  }, [user])

  // Login com Google: popup primeiro (conclui na própria página, sem
  // navegação) e redirect só como fallback quando o popup é bloqueado
  // pelo navegador. Antes era só redirect: se a navegação não
  // acontecesse, a tela ficava travada em "Carregando...".
  const loginGoogle = useCallback(async () => {
    try {
      return await signInWithPopup(auth, googleProvider)
    } catch (err) {
      if (err?.code === 'auth/popup-blocked' || err?.code === 'auth/operation-not-supported-in-this-environment') {
        return await signInWithRedirect(auth, googleProvider)
      }
      throw err
    }
  }, [])

  // Login por E-mail e Senha. A checagem de verificação acontece no
  // listener de auth; a flag fica ligada até ele concluir, para o app
  // não aparecer antes da decisão de bloquear ou liberar.
  const loginEmail = useCallback(async (email, senha) => {
    setVerificandoAcesso(true)
    try {
      return await signInWithEmailAndPassword(auth, email, senha)
    } catch (err) {
      setVerificandoAcesso(false)
      throw err
    }
  }, [])

  // Cadastro com envio de verificação por e-mail. A conta é criada e o
  // e-mail de confirmação é enviado, mas o acesso ao app fica bloqueado
  // na tela de confirmação até o e-mail ser confirmado (o listener de
  // auth não aplica o bloqueio durante o cadastro — ele é aplicado aqui
  // no fim, para o envio do e-mail e a criação do perfil acontecerem
  // antes, com o usuário ainda logado).
  const cadastrarEmail = useCallback(async (nome, email, senha, objetivo) => {
    cadastroEmAndamentoRef.current = true
    setVerificandoAcesso(true)
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, senha)
      const newUser = userCredential.user

      try {
        await sendEmailVerification(newUser, actionCodeSettings)
      } catch (err) {
        // A conta já foi criada: não falha o cadastro por causa do envio.
        // A tela de confirmação permite reenviar o e-mail.
        console.warn('Não foi possível enviar o e-mail de verificação agora; o usuário poderá reenviar pela tela de confirmação.', err)
      }
      try {
        await criarPerfilUsuarioSeNaoExiste(newUser, { nome, objetivo, exigeVerificacaoEmail: true, emailVerificado: false })
      } catch (err) {
        // A conta já foi criada e a pessoa está logada: falhar o
        // cadastro aqui deixaria a sessão viva SEM bloqueio e o app
        // abriria para e-mail não confirmado. O perfil nasce depois,
        // ao confirmar o e-mail (confirmarVerificacao) ou no próximo
        // login já confirmado — o `ref` do convite continua guardado.
        console.error('Erro ao criar o perfil no cadastro; ele será criado ao confirmar o e-mail:', err)
      }

      encerrarEscutaPerfil()
      setUsuarioDados(null)
      setBloqueioVerificacao(deveBloquearEmailNaoConfirmado(newUser) ? newUser.email : null)

      return userCredential
    } finally {
      cadastroEmAndamentoRef.current = false
      // O bloqueio já foi aplicado acima; só então o app pode voltar a
      // renderizar (a tela de confirmação, não as telas principais).
      setVerificandoAcesso(false)
    }
  }, [criarPerfilUsuarioSeNaoExiste, encerrarEscutaPerfil])

  // Logout explícito: marca a saída para o App voltar ao Início e
  // não reaproveitar a tela atual como destino da próxima conta.
  // (Sessão expirada sem essa marca mantém o destino preservado.)
  const logout = useCallback(async () => {
    limparCacheAbertura()
    try {
      window.sessionStorage.setItem('gymwars_logout_explicito', '1')
    } catch {
      // Sem sessionStorage, o logout segue normalmente.
    }
    try {
      return await signOut(auth)
    } catch (err) {
      try {
        window.sessionStorage.removeItem('gymwars_logout_explicito')
      } catch {
        // Nada a limpar.
      }
      throw err
    }
  }, [])

  // Value memoizado: sem isso, cada render do provedor (ex.: ligar/
  // desligar verificandoAcesso) criava um objeto novo e re-renderizava
  // TODOS os consumidores do contexto, mesmo sem nada mudar para eles.
  // As funções têm identidade estável (useCallback acima); o value só
  // muda quando user/usuarioDados/loading/bloqueio/erro mudam.
  const value = useMemo(() => ({
    user: user || (loading ? usuarioProvisorioDoCache(cacheAbertura) : null),
    restaurandoSessao: loading && !user && Boolean(cacheAbertura),
    usuarioDados,
    loading,
    loginGoogle,
    loginEmail,
    cadastrarEmail,
    redefinirSenha,
    realizarCheckinDiario,
    adicionarXp,
    atualizarUsuario,
    logout,
    // Verificação de e-mail (bloqueio de conta não confirmada)
    bloqueioVerificacao,
    reenviarEmailVerificacao,
    confirmarVerificacao,
    concluirFluxoResetSenha,
    // Falha ao carregar o perfil (sessão mantida, tela de erro)
    erroCarregamento,
    tentarCarregarSessaoNovamente
  }), [
    user,
    cacheAbertura,
    usuarioDados,
    loading,
    bloqueioVerificacao,
    erroCarregamento,
    loginGoogle,
    loginEmail,
    cadastrarEmail,
    redefinirSenha,
    realizarCheckinDiario,
    adicionarXp,
    atualizarUsuario,
    logout,
    reenviarEmailVerificacao,
    confirmarVerificacao,
    concluirFluxoResetSenha,
    tentarCarregarSessaoNovamente,
  ])

  // Conta de senha não confirmada NUNCA monta o app (nem atrás de um
  // overlay, onde as telas já buscariam dados): enquanto a decisão
  // está pendente (reload no login/cadastro/abertura) mostra só o
  // carregamento; decidida, mostra a tela de confirmação em qualquer
  // rota — a URL fica intacta, então confirmar libera na tela que a
  // pessoa queria abrir (deep link, /loja?pagamento=..., ?ref=...).
  // Única exceção: o fluxo de redefinição de senha pelo link do
  // e-mail, que precisa funcionar mesmo bloqueado.
  const candidataBloqueio = deveBloquearEmailNaoConfirmado(user)
  const mostrarBloqueio = !fluxoResetSenhaAtivo && (bloqueioVerificacao || candidataBloqueio)
  const decisaoPendente = mostrarBloqueio && !bloqueioVerificacao && (loading || verificandoAcesso)

  return (
    <AuthContext.Provider value={value}>
      {decisaoPendente ? (
        <TelaAbertura />
      ) : mostrarBloqueio ? (
        <TelaVerificacaoEmail email={bloqueioVerificacao || user?.email} />
      ) : erroCarregamento && user ? (
        <TelaErroCarregamento />
      ) : loading && !cacheAbertura ? (
        // Abertura: enquanto a sessão resolve (IndexedDB + eventual
        // renovação de token/App Check na rede), mostra a splash da
        // marca — NUNCA tela vazia. Antes, este ramo renderizava só
        // `{!loading && children}`, ou seja, nada: a splash do HTML
        // sumia quando o React montava e ficava preto até o Auth
        // responder (~9s no vídeo do dono, 14 dez 2026). As telas
        // continuam sem montar antes da decisão (bloqueio de e-mail
        // não confirmado segue fail-closed); só a pintura muda.
        <TelaAbertura />
      ) : (
        <>
          {children}
          {verificandoAcesso && (
            <div className="fixed inset-0 z-50">
              <TelaAbertura />
            </div>
          )}
        </>
      )}
    </AuthContext.Provider>
  )
}

// Tela de erro ao carregar o perfil: o login deu certo, mas a leitura
// do perfil falhou (rede, App Check, regras). A sessão continua viva —
// "Tentar de novo" recarrega a sessão sem pedir a senha, e sair é uma
// opção explícita da pessoa (nunca um signOut silencioso).
function TelaErroCarregamento() {
  const { tentarCarregarSessaoNovamente, logout } = useAuth()
  const [tentando, setTentando] = useState(false)

  const handleTentarNovamente = async () => {
    if (tentando) return
    setTentando(true)
    try {
      await tentarCarregarSessaoNovamente()
    } finally {
      setTentando(false)
    }
  }

  return (
    <div className="min-h-screen bg-darkBg text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4 fade-in">
        <div className="text-center pt-6 pb-2">
          <WifiOff className="w-12 h-12 text-brand mx-auto mb-3" />
          <h1 className="font-black text-2xl italic tracking-wider">OPS, ALGO FALHOU</h1>
          <p className="text-sm text-gray-400 mt-2 leading-relaxed">
            Seu login deu certo, mas não conseguimos carregar seu perfil agora.
            Pode ser a conexão — tente de novo em instantes.
          </p>
        </div>

        <div className="space-y-3 bg-cardBg p-4 rounded-xl border border-gray-800">
          <button
            type="button"
            onClick={handleTentarNovamente}
            disabled={tentando}
            className="w-full bg-brand text-black font-bold p-3 rounded-lg hover:opacity-90 disabled:opacity-50 transition-all flex items-center justify-center gap-2 text-sm"
          >
            {tentando ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <RefreshCw className="w-5 h-5" />
            )}
            {tentando ? 'Tentando...' : 'Tentar de novo'}
          </button>
          <button
            type="button"
            onClick={() => logout()}
            className="w-full text-gray-400 font-medium p-2 rounded-lg hover:text-white transition-all flex items-center justify-center gap-2 text-xs"
          >
            <LogOut className="w-4 h-4" />
            Sair e usar outra conta
          </button>
        </div>
      </div>
    </div>
  )
}

// Tela de "confirme seu e-mail": bloqueia o acesso de qualquer conta
// de e-mail/senha (nova ou antiga) até a confirmação, em qualquer
// rota. O usuário continua logado, então "Já confirmei, verificar de
// novo" pode recarregar o usuário com reload() e checar
// emailVerified, "Reenviar" funciona sem pedir a senha e "Sair /
// trocar de conta" é a saída de quem digitou o e-mail errado no
// cadastro (sair e criar outra conta com o e-mail certo).
function TelaVerificacaoEmail({ email }) {
  const { reenviarEmailVerificacao, confirmarVerificacao, logout } = useAuth()
  const [verificando, setVerificando] = useState(false)
  const [reenviando, setReenviando] = useState(false)
  const [saindo, setSaindo] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [msg, setMsg] = useState({ tipo: '', texto: '' })
  // Travas por ref contra clique repetido: o estado (disabled) só vale
  // depois do próximo render, um toque duplo rápido passaria por ele.
  const acaoEmAndamentoRef = useRef(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  // Checagem silenciosa: libera o bloqueio sozinho se o e-mail já foi
  // confirmado (p.ex. a pessoa confirmou em outra aba e voltou ao app).
  // Uma checagem por vez (ref) — nunca dispara em loop nem em paralelo.
  const checandoRef = useRef(false)
  const checarSilencioso = async () => {
    if (checandoRef.current) return
    checandoRef.current = true
    try {
      await confirmarVerificacao()
    } catch {
      // confirmarVerificacao retorna {sucesso:false} em vez de lançar;
      // se lançar, a tela só continua esperando — nunca trava.
    } finally {
      checandoRef.current = false
    }
  }

  // Uma checagem ao montar a tela.
  useEffect(() => {
    checarSilencioso()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Uma checagem cada vez que a janela volta a ter foco.
  useEffect(() => {
    const aoVoltarFoco = () => {
      checarSilencioso()
    }
    window.addEventListener('focus', aoVoltarFoco)
    return () => window.removeEventListener('focus', aoVoltarFoco)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleConfirmar = async () => {
    if (verificando || acaoEmAndamentoRef.current) return
    acaoEmAndamentoRef.current = true
    setVerificando(true)
    setMsg({ tipo: '', texto: '' })
    try {
      const res = await confirmarVerificacao()
      if (!res.sucesso) {
        setMsg({ tipo: 'erro', texto: res.erro })
      }
      // Se deu certo, o bloqueio é liberado e o app abre sozinho.
    } finally {
      // Sempre destrava o botão, mesmo se a checagem lançar erro.
      acaoEmAndamentoRef.current = false
      setVerificando(false)
    }
  }

  const handleReenviar = async () => {
    if (reenviando || cooldown > 0 || acaoEmAndamentoRef.current) return
    acaoEmAndamentoRef.current = true
    setReenviando(true)
    setMsg({ tipo: '', texto: '' })
    try {
      const res = await reenviarEmailVerificacao()
      if (res.sucesso) {
        setMsg({ tipo: 'sucesso', texto: 'E-mail de confirmação reenviado! Verifique sua caixa de entrada.' })
        setCooldown(60)
      } else {
        setMsg({ tipo: 'erro', texto: res.erro })
        // Cooldown curto também no erro: evita rajada de cliques
        // martelando o envio (o Firebase limita por conta de qualquer
        // forma, mas a tela não precisa ajudar a bater no limite).
        setCooldown(15)
      }
    } finally {
      acaoEmAndamentoRef.current = false
      setReenviando(false)
    }
  }

  const handleSair = async () => {
    if (saindo || acaoEmAndamentoRef.current) return
    acaoEmAndamentoRef.current = true
    setSaindo(true)
    try {
      // Logout explícito: volta para a tela de login sem reaproveitar
      // a rota protegida desta conta para a próxima (ver App.jsx).
      await logout()
    } catch {
      setMsg({ tipo: 'erro', texto: 'Não foi possível sair agora. Tente novamente.' })
      acaoEmAndamentoRef.current = false
      setSaindo(false)
    }
  }

  return (
    <div className="min-h-screen bg-darkBg text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4 fade-in">
        <div className="text-center pt-6 pb-2">
          <MailCheck className="w-12 h-12 text-brand mx-auto mb-3" />
          <h1 className="font-black text-2xl italic tracking-wider">CONFIRME SEU E-MAIL</h1>
          <p className="text-sm text-gray-400 mt-2 leading-relaxed">
            Enviamos um link de confirmação para{' '}
            <span className="text-white font-bold break-all">{email}</span>.
            Clique no link para ativar sua conta e entrar no Gym Wars.
          </p>
          <p className="text-xs text-gray-500 mt-2">
            Não encontrou o e-mail? Verifique a caixa de spam ou lixo eletrônico.
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Digitou o e-mail errado? Toque em “Sair / trocar de conta” e crie outra conta com o e-mail certo.
          </p>
        </div>

        {msg.texto && (
          <div role="alert" aria-live="polite" className={`p-3 rounded-xl text-xs text-center border ${msg.tipo === 'erro' ? 'bg-red-500/10 border-red-500/40 text-red-400' : 'bg-green-500/10 border-green-500/40 text-green-400'}`}>
            {msg.texto}
          </div>
        )}

        <div className="space-y-3 bg-cardBg p-4 rounded-xl border border-gray-800">
          <button
            type="button"
            onClick={handleConfirmar}
            disabled={verificando}
            className="w-full bg-brand text-black font-bold p-3 rounded-lg hover:opacity-90 disabled:opacity-50 transition-all flex items-center justify-center gap-2 text-sm"
          >
            {verificando ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
            {verificando ? 'Verificando...' : 'Já confirmei, verificar de novo'}
          </button>
          <button
            type="button"
            onClick={handleReenviar}
            disabled={reenviando || cooldown > 0}
            className="w-full bg-gray-900 border border-gray-700 text-white font-bold p-3 rounded-lg hover:border-brand disabled:opacity-50 transition-all flex items-center justify-center gap-2 text-sm"
          >
            <Send className="w-4 h-4" />
            {cooldown > 0 ? `Reenviar novamente em ${cooldown}s` : reenviando ? 'Enviando...' : 'Reenviar e-mail de confirmação'}
          </button>
          <button
            type="button"
            onClick={handleSair}
            disabled={saindo}
            className="w-full text-gray-400 font-medium p-2 rounded-lg hover:text-white disabled:opacity-50 transition-all flex items-center justify-center gap-2 text-xs"
          >
            <LogOut className="w-4 h-4" />
            {saindo ? 'Saindo...' : 'Sair / trocar de conta'}
          </button>
        </div>
      </div>
    </div>
  )
}
