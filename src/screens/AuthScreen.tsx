import { useState } from 'react';
import { Shield, Mail, Lock, User, Loader2, Target } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { OBJETIVOS } from '@/lib/constants';

export default function AuthScreen() {
  const { signIn, signUp, signInWithGoogle } = useAuth();
  const { show } = useToast();
  const [aba, setAba] = useState<'login' | 'cadastro'>('login');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [objetivo, setObjetivo] = useState<string>(OBJETIVOS[0]);
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    if (busy) return;
    if (!email || !senha) return show('Preencha e-mail e senha!', 'error');
    if (aba === 'cadastro' && !nome) return show('Digite seu nome completo!', 'error');
    if (senha.length < 6) return show('A senha deve ter pelo menos 6 caracteres.', 'error');
    setBusy(true);
    const { error } = aba === 'login' ? await signIn(email, senha) : await signUp(nome, email, senha, objetivo);
    setBusy(false);
    if (error) show(error, 'error');
    else if (aba === 'cadastro') show('Personagem RPG criado com sucesso!', 'success');
  }

  async function handleGoogle() {
    if (busy) return;
    setBusy(true);
    const { error } = await signInWithGoogle();
    setBusy(false);
    if (error) show(error, 'error');
  }

  return (
    <div className="min-h-screen flex flex-col justify-center px-5 py-10 max-w-md mx-auto">
      <div className="text-center mb-8 animate-slide-up">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-brand/10 border border-brand/30 mb-4">
          <Shield className="w-8 h-8 text-brand" />
        </div>
        <h1 className="text-3xl font-black italic tracking-wider">
          GYM<span className="text-brand">RPG</span>
        </h1>
        <p className="text-sm text-gray-400 mt-1">Transforme treinos em aventura</p>
      </div>

      <button
        onClick={handleGoogle}
        disabled={busy}
        className="w-full bg-white text-gray-900 font-bold p-3 rounded-xl flex items-center justify-center gap-2 hover:bg-gray-100 transition-all text-sm disabled:opacity-50 mb-4"
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
        </svg>
        Entrar com Google
      </button>

      <div className="relative flex py-1 items-center mb-4">
        <div className="flex-grow border-t border-gray-800" />
        <span className="flex-shrink mx-4 text-xs text-gray-500">ou e-mail</span>
        <div className="flex-grow border-t border-gray-800" />
      </div>

      <div className="flex border-b border-gray-800 mb-5">
        <button
          onClick={() => setAba('login')}
          className={`flex-1 pb-3 font-bold text-sm transition-colors ${aba === 'login' ? 'text-brand border-b-2 border-brand' : 'text-gray-400 border-b-2 border-transparent'}`}
        >
          Entrar
        </button>
        <button
          onClick={() => setAba('cadastro')}
          className={`flex-1 pb-3 font-bold text-sm transition-colors ${aba === 'cadastro' ? 'text-brand border-b-2 border-brand' : 'text-gray-400 border-b-2 border-transparent'}`}
        >
          Criar Conta
        </button>
      </div>

      <div className="bg-cardBg p-5 rounded-2xl border border-gray-800 space-y-4 animate-fade-in">
        {aba === 'cadastro' && (
          <Field icon={<User className="w-4 h-4" />} label="Nome Completo">
            <input
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Carlos Silva"
              className="w-full bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand transition-colors"
            />
          </Field>
        )}
        <Field icon={<Mail className="w-4 h-4" />} label="E-mail">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seu@email.com"
            className="w-full bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand transition-colors"
          />
        </Field>
        <Field icon={<Lock className="w-4 h-4" />} label="Senha">
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder="Mínimo 6 caracteres"
            className="w-full bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand transition-colors"
          />
        </Field>

        {aba === 'cadastro' && (
          <Field icon={<Target className="w-4 h-4" />} label="Seu Objetivo Principal">
            <select
              value={objetivo}
              onChange={(e) => setObjetivo(e.target.value)}
              className="w-full bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand transition-colors"
            >
              {OBJETIVOS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </Field>
        )}

        <button
          onClick={handleSubmit}
          disabled={busy}
          className="w-full bg-brand text-black font-bold p-3 rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {aba === 'login' ? 'Entrar' : 'Criar Personagem RPG'}
        </button>
      </div>
    </div>
  );
}

function Field({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs text-gray-400 flex items-center gap-1.5">
        <span className="text-gray-500">{icon}</span>
        {label}
      </label>
      {children}
    </div>
  );
}
