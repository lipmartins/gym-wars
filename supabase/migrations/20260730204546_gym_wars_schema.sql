/*
# Gym Wars - Core Schema

1. Overview
Gym Wars is a real-time fitness competition app. Users sign up with email/password,
earn points via daily check-ins and goals, compete in monthly rankings, create groups,
chat (group + private), and plan monthly workouts.

2. New Tables
- `profiles`: extends auth.users with nickname, points, workout plan, goals, friends, groups.
  - id (uuid, PK, FK auth.users, CASCADE)
  - nome (text, not null)
  - email (text, not null)
  - nickname (text, unique, not null) - auto-generated handle
  - pontos_hoje (int, default 0) - points earned today
  - pontos_mes_atual (int, default 0) - points this month
  - pontos_mes_anterior (int, default 0) - points last month (for previous ranking)
  - mes_atual (text) - e.g. '2026-07', used to detect month rollover
  - treino_mensal (jsonb, default '{}') - { segunda: [...exercises], ... }
  - metas_concluidas_hoje (text[], default '{}') - goal ids completed today
  - data_ultima_meta (date) - date of last goal reset
  - amigos (text[], default '{}') - friend nicknames
  - grupos (text[], default '{}') - group ids the user belongs to
  - created_at (timestamptz)
- `groups`: workout groups with members and admin.
  - id (uuid, PK)
  - nome (text, not null)
  - adm (text, not null) - admin nickname
  - membros (text[], default '{}') - member nicknames
  - created_at (timestamptz)
- `group_messages`: messages in group chats.
  - id (uuid, PK)
  - group_id (uuid, FK groups, CASCADE)
  - nickname (text, not null) - sender nickname
  - texto (text)
  - foto (text) - base64 image data for check-in photos
  - created_at (timestamptz)
- `private_messages`: direct messages between two friends.
  - id (uuid, PK)
  - chat_id (text, not null) - sorted nicknames joined by '_chat_'
  - nickname (text, not null) - sender nickname
  - texto (text)
  - foto (text)
  - created_at (timestamptz)
- `group_invites`: pending group invitations sent to users.
  - id (uuid, PK)
  - group_id (uuid, FK groups, CASCADE)
  - group_name (text, not null)
  - sender_nickname (text, not null)
  - invitee_uid (uuid, FK profiles, CASCADE)
  - created_at (timestamptz)

3. Security (RLS)
- profiles: all authenticated users can SELECT (for rankings + friend lookup);
  users can INSERT/UPDATE/DELETE only their own row.
- groups: all authenticated can SELECT; any authenticated can INSERT (create);
  only the group admin can UPDATE/DELETE.
- group_messages: only group members can SELECT/INSERT; only the author can DELETE.
- private_messages: only chat participants can SELECT/INSERT; only author can DELETE.
- group_invites: invitee can SELECT/DELETE their invites; any authenticated can INSERT
  (to send invites to others).

4. Notes
- "My nickname" is resolved in policies via a subquery to profiles.
- Owner columns default to auth.uid() where applicable.
*/

-- profiles
CREATE TABLE IF NOT EXISTS profiles (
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
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_all" ON profiles;
CREATE POLICY "profiles_select_all" ON profiles FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_insert_own" ON profiles;
CREATE POLICY "profiles_insert_own" ON profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_delete_own" ON profiles;
CREATE POLICY "profiles_delete_own" ON profiles FOR DELETE
  TO authenticated USING (auth.uid() = id);

-- groups
CREATE TABLE IF NOT EXISTS groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  adm text NOT NULL,
  membros text[] NOT NULL DEFAULT '{}'::text[],
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "groups_select_all" ON groups;
CREATE POLICY "groups_select_all" ON groups FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "groups_insert_any" ON groups;
CREATE POLICY "groups_insert_any" ON groups FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "groups_update_adm" ON groups;
CREATE POLICY "groups_update_adm" ON groups FOR UPDATE
  TO authenticated
  USING (adm = (SELECT nickname FROM profiles WHERE id = auth.uid()))
  WITH CHECK (adm = (SELECT nickname FROM profiles WHERE id = auth.uid()));

DROP POLICY IF EXISTS "groups_delete_adm" ON groups;
CREATE POLICY "groups_delete_adm" ON groups FOR DELETE
  TO authenticated
  USING (adm = (SELECT nickname FROM profiles WHERE id = auth.uid()));

-- group_messages
CREATE TABLE IF NOT EXISTS group_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  nickname text NOT NULL,
  texto text,
  foto text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE group_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "group_messages_select_members" ON group_messages;
CREATE POLICY "group_messages_select_members" ON group_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM groups g
      WHERE g.id = group_messages.group_id
      AND g.membros @> ARRAY[(SELECT nickname FROM profiles WHERE id = auth.uid())]
    )
  );

DROP POLICY IF EXISTS "group_messages_insert_members" ON group_messages;
CREATE POLICY "group_messages_insert_members" ON group_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM groups g
      WHERE g.id = group_messages.group_id
      AND g.membros @> ARRAY[(SELECT nickname FROM profiles WHERE id = auth.uid())]
    )
  );

DROP POLICY IF EXISTS "group_messages_delete_author" ON group_messages;
CREATE POLICY "group_messages_delete_author" ON group_messages FOR DELETE
  TO authenticated
  USING (nickname = (SELECT nickname FROM profiles WHERE id = auth.uid()));

-- private_messages
CREATE TABLE IF NOT EXISTS private_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id text NOT NULL,
  nickname text NOT NULL,
  texto text,
  foto text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "private_messages_select_participants" ON private_messages;
CREATE POLICY "private_messages_select_participants" ON private_messages FOR SELECT
  TO authenticated
  USING (
    chat_id LIKE '%' || (SELECT nickname FROM profiles WHERE id = auth.uid()) || '%'
  );

DROP POLICY IF EXISTS "private_messages_insert_participants" ON private_messages;
CREATE POLICY "private_messages_insert_participants" ON private_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    chat_id LIKE '%' || (SELECT nickname FROM profiles WHERE id = auth.uid()) || '%'
  );

DROP POLICY IF EXISTS "private_messages_delete_author" ON private_messages;
CREATE POLICY "private_messages_delete_author" ON private_messages FOR DELETE
  TO authenticated
  USING (nickname = (SELECT nickname FROM profiles WHERE id = auth.uid()));

-- group_invites
CREATE TABLE IF NOT EXISTS group_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  group_name text NOT NULL,
  sender_nickname text NOT NULL,
  invitee_uid uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE group_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "group_invites_select_invitee" ON group_invites;
CREATE POLICY "group_invites_select_invitee" ON group_invites FOR SELECT
  TO authenticated USING (invitee_uid = auth.uid());

DROP POLICY IF EXISTS "group_invites_insert_any" ON group_invites;
CREATE POLICY "group_invites_insert_any" ON group_invites FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "group_invites_delete_invitee" ON group_invites;
CREATE POLICY "group_invites_delete_invitee" ON group_invites FOR DELETE
  TO authenticated USING (invitee_uid = auth.uid());

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_group_messages_group_id ON group_messages(group_id, created_at);
CREATE INDEX IF NOT EXISTS idx_private_messages_chat_id ON private_messages(chat_id, created_at);
CREATE INDEX IF NOT EXISTS idx_group_invites_invitee ON group_invites(invitee_uid);
CREATE INDEX IF NOT EXISTS idx_profiles_nickname ON profiles(nickname);
CREATE INDEX IF NOT EXISTS idx_profiles_pontos_mes ON profiles(pontos_mes_atual DESC);
