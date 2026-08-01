import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, type Profile } from '@/lib/supabase';
import { gerarNickname, todayISO } from '@/lib/constants';

type AuthContextType = {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setProfileState: (p: Profile | null) => void;
  loginEmail: (email: string, senha: string) => Promise<void>;
  cadastrarEmail: (nome: string, email: string, senha: string, objetivo: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (uid: string) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setProfile(data as Profile | null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfile(user.id);
  }, [user, loadProfile]);

  const setProfileState = useCallback((p: Profile | null) => setProfile(p), []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      if (!mounted) return;
      const s = data.session;
      setUser(s?.user ?? null);
      if (s?.user) {
        loadProfile(s.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event: string, session: Session | null) => {
        setUser(session?.user ?? null);
        if (session?.user) {
          loadProfile(session.user.id);
        } else {
          setProfile(null);
        }
      },
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  async function ensureProfile(u: User, nome: string, objetivo: string) {
    const { data: existing } = await supabase.from('profiles').select('*').eq('id', u.id).maybeSingle();
    if (existing) {
      await loadProfile(u.id);
      return;
    }

    const nick = gerarNickname(nome || u.email || 'atleta', u.id);
    const hoje = todayISO();
    const mesAtual = hoje.substring(0, 7);

    const novo: Partial<Profile> = {
      id: u.id,
      nome: nome || u.email?.split('@')[0] || 'Atleta',
      email: u.email || '',
      nickname: nick,
      xp: 0,
      xp_temporada: 0,
      mes_temporada: mesAtual,
      forca: 10,
      resistencia: 10,
      disciplina: 10,
      streak: 0,
      best_streak: 0,
      checkins_total: 0,
      treinos_total: 0,
      historico_dias: {},
      historico_fotos: [],
      evolucao_corporal: [],
      metas_concluidas_hoje: [],
      treino_mensal: {},
      amigos: [],
      grupos: [],
      objetivo: objetivo || 'Saúde',
      photo_url: '',
      data_ultima_atividade: hoje,
    };

    await supabase.from('profiles').insert(novo);
    await loadProfile(u.id);
  }

  async function loginEmail(email: string, senha: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });
    if (error) throw error;
    if (data.user) await loadProfile(data.user.id);
  }

  async function cadastrarEmail(nome: string, email: string, senha: string, objetivo: string) {
    const { data, error } = await supabase.auth.signUp({ email, password: senha });
    if (error) throw error;
    if (data.user) await ensureProfile(data.user, nome, objetivo);
  }

  async function signOut() {
    await supabase.auth.signOut();
    setProfile(null);
  }

  const value: AuthContextType = {
    user,
    profile,
    loading,
    signOut,
    refreshProfile,
    setProfileState,
    loginEmail,
    cadastrarEmail,
  };

  return <AuthContext.Provider value={value}>{!loading && children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
