import { useState } from 'react';
import { Shield } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { OBJETIVOS } from '@/lib/constants';

function traduzirErroAuth(e: { message?: string; code?: string }): string {
  const msg = e?.message || '';
  const map: Record<string, string> = {
    'Invalid login credentials': 'E-mail ou senha incorretos.',
    'User already registered': 'Este e-mail já está cadastrado.',
    'Password should be at least 6 characters': 'A senha deve ter pelo menos 6 caracteres.',
    'Unable to validate email address': 'E-mail inválido.',
  };
  return map[msg] || msg || 'Erro inesperado.';
}

export default function AuthScreen() {
  const { loginEmail, cadastrarEmail } = useAuth();
  const [aba, setAba] = useState<'login' | 'cadastro'>('login');
  const [loading, setLoading] = useState(false);
  const [erroMsg, setErroMsg] = useState('');

  const [logEmail, setLogEmail] = useState('');
  const [logSenha, setLogSenha] = useState('');
  const [regNome, setRegNome] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regSenha, setRegSenha] = useState('');
  const [regObjetivo, setRegObjetivo] = useState<string>(OBJETIVOS[0]);

  async function handleLogin() {
    if (!logEmail || !logSenha) {
      setErroMsg('Preencha todos os campos!');
      return;
    }
    setLoading(true);
    setErroMsg('');
    try {
      await loginEmail(logEmail, logSenha);
    } catch (e) {
      setErroMsg(traduzirErroAuth(e as { message?: string }));
    } finally {
      setLoading(false);
    }
  }

  async function handleCadastro() {
    if (!regNome || !regEmail || !regSenha) {
      setErroMsg('Preencha todos os campos!');
      return;
    }
    setLoading(true);
    setErroMsg('');
    try {
      await cadastrarEmail(regNome, regEmail, regSenha, regObjetivo);
    } catch (e) {
      setErroMsg(traduzirErroAuth(e as { message?: string }));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-4 fade-in">
      <div className="text-center pt-6 pb-2">
        <Shield className="w-12 h-12 text-brand mx-auto mb-2" />
        <h1 className="font-black text-3xl italic tracking-wider">
          GYM<span className="text-brand">RPG</span>
        </h1>
        <p className="text-xs text-gray-400 mt-1">Transforme seus treinos em uma aventura RPG</p>
      </div>

      {erroMsg && (
        <div className="bg-red-500/10 border border-red-500/40 text-red-400 p-3 rounded-xl text-xs text-center">
          {erroMsg}
        </div>
      )}

      <div className="flex border-b border-gray-800 mb-4">
        <button
          onClick={() => { setAba('login'); setErroMsg(''); }}
          className={`flex-1 pb-2 font-bold text-sm ${aba === 'login' ? 'text-brand border-b-2 border-brand' : 'text-gray-400'}`}
        >
          Entrar
        </button>
        <button
          onClick={() => { setAba('cadastro'); setErroMsg(''); }}
          className={`flex-1 pb-2 font-medium text-sm ${aba === 'cadastro' ? 'text-brand border-b-2 border-brand' : 'text-gray-400'}`}
        >
          Criar Conta
        </button>
      </div>

      {aba === 'login' ? (
        <div className="space-y-3 bg-cardBg p-4 rounded-xl border border-gray-800 fade-in">
          <div>
            <label className="text-xs text-gray-400 block mb-1">E-mail</label>
            <input
              type="email"
              value={logEmail}
              onChange={(e) => setLogEmail(e.target.value)}
              placeholder="seu@email.com"
              className="w-full bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="text-xs text-gray-400 block mb-1">Senha</label>
            <input
              type="password"
              value={logSenha}
              onChange={(e) => setLogSenha(e.target.value)}
              placeholder="******"
              className="w-full bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            />
          </div>
          <button
            onClick={handleLogin}
            disabled={loading}
            className="w-full bg-brand text-black font-bold p-3 rounded-lg hover:opacity-90 disabled:opacity-50"
          >
            {loading ? 'Carregando...' : 'Entrar'}
          </button>
        </div>
      ) : (
        <div className="space-y-3 bg-cardBg p-4 rounded-xl border border-gray-800 fade-in">
          <div>
            <label className="text-xs text-gray-400 block mb-1">Nome Completo</label>
            <input
              type="text"
              value={regNome}
              onChange={(e) => setRegNome(e.target.value)}
              placeholder="Ex: Carlos Silva"
              className="w-full bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="text-xs text-gray-400 block mb-1">E-mail</label>
            <input
              type="email"
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
              placeholder="seu@email.com"
              className="w-full bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="text-xs text-gray-400 block mb-1">Senha</label>
            <input
              type="password"
              value={regSenha}
              onChange={(e) => setRegSenha(e.target.value)}
              placeholder="******"
              className="w-full bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="text-xs text-gray-400 block mb-1">Seu Objetivo Principal</label>
            <select
              value={regObjetivo}
              onChange={(e) => setRegObjetivo(e.target.value)}
              className="w-full bg-darkBg border border-gray-700 p-3 rounded-lg text-sm text-white focus:outline-none focus:border-brand"
            >
              {OBJETIVOS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>
          <button
            onClick={handleCadastro}
            disabled={loading}
            className="w-full bg-brand text-black font-bold p-3 rounded-lg hover:opacity-90 disabled:opacity-50"
          >
            {loading ? 'Criando...' : 'Criar Personagem RPG'}
          </button>
        </div>
      )}
    </section>
  );
}
