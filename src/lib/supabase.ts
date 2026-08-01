import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export type Profile = {
  id: string;
  nome: string;
  email: string;
  nickname: string;
  xp: number;
  xp_temporada: number;
  mes_temporada: string;
  forca: number;
  resistencia: number;
  disciplina: number;
  streak: number;
  best_streak: number;
  checkins_total: number;
  treinos_total: number;
  historico_dias: Record<string, string>;
  historico_fotos: FotoHistorico[];
  evolucao_corporal: EvolucaoCorporal[];
  metas_concluidas_hoje: string[];
  treino_mensal: Record<string, string[]>;
  amigos: string[];
  grupos: string[];
  objetivo: string;
  photo_url: string;
  data_ultima_atividade: string;
  created_at: string;
};

export type FotoHistorico = {
  tipo: string;
  url: string;
  data: string;
};

export type EvolucaoCorporal = {
  id: string;
  data: string;
  frente: string;
  lado: string;
  costas: string;
};

export type Message = {
  id: string;
  nickname: string;
  texto: string;
  foto?: string;
  created_at: string;
  group_id?: string;
  chat_id?: string;
};

export type Group = {
  id: string;
  nome: string;
  adm: string;
  membros: string[];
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
