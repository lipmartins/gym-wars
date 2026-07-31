import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, type Profile } from '@/lib/supabase';
import { currentMonthKey, gerarNickname, todayISO, yesterdayISO } from '@/lib/constants';

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signUp: (nome: string, email: string, password: string, objetivo: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setProfileState: (p: Profile | null) => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadProfile(uid: string): Promise<Profile | null> {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (error || !data) return null;
    const p = data as Profile;

    const hoje = todayISO();
    const ontem = yesterdayISO();

    // Daily reset + streak logic
    if (p.data_ultima_atividade !== hoje) {
      const novaStreak = p.data_ultima_atividade === ontem ? p.streak : 0;
      const update: Record<string, unknown> = {
        metas_concluidas_hoje: [],
        data_ultima_atividade: hoje,
        streak: novaStreak,
      };
      if (p.data_ultima_meta !== hoje) {
        update.data_ultima_meta = hoje;
      }
      await supabase.from('profiles').update(update).eq('id', uid);
      p.metas_concluidas_hoje = [];
      p.data_ultima_atividade = hoje;
      p.streak = novaStreak;
      if (p.data_ultima_meta !== hoje) p.data_ultima_meta = hoje;
    }

    setProfile(p);
    return p;
  }

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) {
        loadProfile(data.session.user.id).finally(() => mounted && setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        (async () => {
          await loadProfile(sess.user.id);
          setLoading(false);
        })();
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const signUp: AuthContextValue['signUp'] = async (nome, email, password, objetivo) => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message };
    const uid = data.user?.id;
    if (!uid) return { error: 'Não foi possível criar a conta.' };

    const nickname = gerarNickname(nome, uid);
    const { error: profileError } = await supabase.from('profiles').insert({
      id: uid,
      nome,
      email,
      nickname,
      objetivo,
      photo_url: '',
      xp: 0,
      forca: 10,
      resistencia: 10,
      disciplina: 10,
      streak: 1,
      best_streak: 1,
      checkins_total: 0,
      treinos_total: 0,
      historico_dias: { [todayISO()]: 'metas' },
      historico_fotos: [],
      treino_mensal: { domingo: ['Dia de Descanso Ativo / Recuperação'] },
      metas_concluidas_hoje: [],
      data_ultima_atividade: todayISO(),
      data_ultima_meta: todayISO(),
      mes_atual: currentMonthKey(),
      amigos: [],
      grupos: [],
    });
    if (profileError) return { error: profileError.message };
    return { error: null };
  };

  const signIn: AuthContextValue['signIn'] = async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return { error: null };
  };

  const signInWithGoogle: AuthContextValue['signInWithGoogle'] = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) return { error: error.message };
    return { error: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
  };

  const refreshProfile = async () => {
    if (user) await loadProfile(user.id);
  };

  const setProfileState = (p: Profile | null) => setProfile(p);

  return (
    <AuthContext.Provider
      value={{ session, user, profile, loading, signUp, signIn, signInWithGoogle, signOut, refreshProfile, setProfileState }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
