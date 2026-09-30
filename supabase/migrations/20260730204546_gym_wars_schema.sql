/*
# Gym Wars - Core Schema Otimizado (Supabase PostgreSQL)
*/

-- 1. EXTENSÕES & APLICABILIDADES
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. TABELA DE PERFIS (PROFILES)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome text NOT NULL,
  email text NOT NULL,
  nickname text UNIQUE NOT NULL,
  pontos_hoje int NOT NULL DEFAULT 0,
  pontos_mes_atual int NOT NULL DEFAULT 0,
  pontos_mes_anterior int NOT NULL DEFAULT 0,
  mes_atual text,
  treino_mensal jsonb NOT NULL DEFAULT '{}'::jsonb,
  metas_concluidas_hoje text[] NOT NULL DEFAULT '{}'::text[],
  data_ultima_meta date,
  amigos text[] NOT NULL DEFAULT '{}'::text[],
  grupos text[] NOT NULL DEFAULT '{}'::text[],
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Função Helper para otimizar busca de Nickname no RLS (evita subqueries repetidas por linha)
CREATE OR REPLACE FUNCTION public.get_my_nickname()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT nickname FROM public.profiles WHERE id = auth.uid();
$$;

-- Políticas RLS - Profiles
DROP POLICY IF EXISTS "profiles_select_all" ON public.profiles;
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_delete_own" ON public.profiles;
CREATE POLICY "profiles_delete_own" ON public.profiles FOR DELETE
  TO authenticated USING (auth.uid() = id);


-- 3. TABELA DE GRUPOS
CREATE TABLE IF NOT EXISTS public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  adm text NOT NULL,
  membros text[] NOT NULL DEFAULT '{}'::text[],
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;

-- Políticas RLS - Groups
DROP POLICY IF EXISTS "groups_select_all" ON public.groups;
CREATE POLICY "groups_select_all" ON public.groups FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "groups_insert_any" ON public.groups;
CREATE POLICY "groups_insert_any" ON public.groups FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "groups_update_allowed" ON public.groups;
CREATE POLICY "groups_update_allowed" ON public.groups FOR UPDATE
  TO authenticated
  USING (
    adm = public.get_my_nickname() 
    OR membros @> ARRAY[public.get_my_nickname()]
  )
  WITH CHECK (true);

DROP POLICY IF EXISTS "groups_delete_adm" ON public.groups;
CREATE POLICY "groups_delete_adm" ON public.groups FOR DELETE
  TO authenticated
  USING (adm = public.get_my_nickname());


-- 4. MENSAGENS DE GRUPO
CREATE TABLE IF NOT EXISTS public.group_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  nickname text NOT NULL,
  texto text,
  foto text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.group_messages ENABLE ROW LEVEL SECURITY;

-- Políticas RLS - Group Messages
DROP POLICY IF EXISTS "group_messages_select_members" ON public.group_messages;
CREATE POLICY "group_messages_select_members" ON public.group_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_messages.group_id
      AND g.membros @> ARRAY[public.get_my_nickname()]
    )
  );

DROP POLICY IF EXISTS "group_messages_insert_members" ON public.group_messages;
CREATE POLICY "group_messages_insert_members" ON public.group_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_messages.group_id
      AND g.membros @> ARRAY[public.get_my_nickname()]
    )
  );

DROP POLICY IF EXISTS "group_messages_delete_author" ON public.group_messages;
CREATE POLICY "group_messages_delete_author" ON public.group_messages FOR DELETE
  TO authenticated
  USING (nickname = public.get_my_nickname());


-- 5. MENSAGENS PRIVADAS
CREATE TABLE IF NOT EXISTS public.private_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id text NOT NULL,
  nickname text NOT NULL,
  texto text,
  foto text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.private_messages ENABLE ROW LEVEL SECURITY;

-- Políticas RLS - Private Messages (Verificação Exata sem Colisão por Substring)
DROP POLICY IF EXISTS "private_messages_select_participants" ON public.private_messages;
CREATE POLICY "private_messages_select_participants" ON public.private_messages FOR SELECT
  TO authenticated
  USING (
    public.get_my_nickname() = split_part(chat_id, '_chat_', 1) OR
    public.get_my_nickname() = split_part(chat_id, '_chat_', 2)
  );

DROP POLICY IF EXISTS "private_messages_insert_participants" ON public.private_messages;
CREATE POLICY "private_messages_insert_participants" ON public.private_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    public.get_my_nickname() = split_part(chat_id, '_chat_', 1) OR
    public.get_my_nickname() = split_part(chat_id, '_chat_', 2)
  );

DROP POLICY IF EXISTS "private_messages_delete_author" ON public.private_messages;
CREATE POLICY "private_messages_delete_author" ON public.private_messages FOR DELETE
  TO authenticated
  USING (nickname = public.get_my_nickname());


-- 6. CONVITES DE GRUPO
CREATE TABLE IF NOT EXISTS public.group_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  group_name text NOT NULL,
  sender_nickname text NOT NULL,
  invitee_uid uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.group_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "group_invites_select_invitee" ON public.group_invites;
CREATE POLICY "group_invites_select_invitee" ON public.group_invites FOR SELECT
  TO authenticated USING (invitee_uid = auth.uid());

DROP POLICY IF EXISTS "group_invites_insert_any" ON public.group_invites;
CREATE POLICY "group_invites_insert_any" ON public.group_invites FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "group_invites_delete_invitee" ON public.group_invites;
CREATE POLICY "group_invites_delete_invitee" ON public.group_invites FOR DELETE
  TO authenticated USING (invitee_uid = auth.uid());


-- 7. ÍNDICES DE ALTA PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_group_messages_group_id ON public.group_messages(group_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_private_messages_chat_id ON public.private_messages(chat_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_group_invites_invitee ON public.group_invites(invitee_uid);
CREATE INDEX IF NOT EXISTS idx_profiles_nickname ON public.profiles(nickname);
CREATE INDEX IF NOT EXISTS idx_profiles_pontos_mes ON public.profiles(pontos_mes_atual DESC);

-- Índice GIN para busca rápida em colunas do tipo Array
CREATE INDEX IF NOT EXISTS idx_groups_membros_gin ON public.groups USING GIN(membros);
CREATE INDEX IF NOT EXISTS idx_profiles_amigos_gin ON public.profiles USING GIN(amigos);
