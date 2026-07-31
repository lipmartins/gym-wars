import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'implicit',
    storageKey: 'gym-wars-auth',
  },
});

export type Profile = {
  id: string;
  nome: string;
  email: string;
  nickname: string;
  photo_url: string;
  objetivo: string;
  // RPG attributes
  xp: number;
  forca: number;
  resistencia: number;
  disciplina: number;
  streak: number;
  best_streak: number;
  checkins_total: number;
  treinos_total: number;
  historico_dias: Record<string, string>;
  historico_fotos: FotoHistorico[];
  // Goals / workout
  treino_mensal: Record<string, string[]>;
  metas_concluidas_hoje: string[];
  data_ultima_meta: string | null;
  data_ultima_atividade: string | null;
  // Social
  amigos: string[];
  grupos: string[];
  created_at: string;
};

export type Group = {
  id: string;
  nome: string;
  adm: string;
  membros: string[];
  created_at: string;
};

export type FotoHistorico = {
  tipo: string;
  url: string;
  data: string;
};

export type Message = {
  id: string;
  nickname: string;
  texto: string | null;
  foto: string | null;
  created_at: string;
};

export type GroupInvite = {
  id: string;
  group_id: string;
  group_name: string;
  sender_nickname: string;
  invitee_uid: string;
  created_at: string;
};
