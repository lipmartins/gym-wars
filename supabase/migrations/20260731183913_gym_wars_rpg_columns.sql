/*
# Gym Wars RPG — Add RPG attributes and tracking columns to profiles

1. Changes to `profiles`
New columns added (all safe — no existing columns dropped or modified):
- `xp` (int, default 0): total XP earned across all time, drives level calculation
- `forca` (int, default 10): RPG strength attribute, gained by training + check-ins
- `resistencia` (int, default 10): RPG resistance/endurance attribute
- `disciplina` (int, default 10): RPG discipline attribute, gained by nutrition goals
- `streak` (int, default 0): current consecutive active days
- `best_streak` (int, default 0): all-time best streak
- `checkins_total` (int, default 0): lifetime check-in count
- `treinos_total` (int, default 0): lifetime workout confirmations
- `historico_dias` (jsonb, default '{}'): map of date strings to activity type
  e.g. { "2026-07-31": "treinou" | "metas" }
- `fotos_evolucao` (jsonb, default '{}'): base64 body-progress photos
  e.g. { frente: "data:image/...", lado: "...", costas: "..." }
- `objetivo` (text, default 'Saúde'): fitness goal selected at sign-up
- `photo_url` (text, default ''): profile picture URL (from Google or placeholder)
- `data_ultima_atividade` (date): last activity date for streak logic

2. Security
No new RLS policies needed — existing policies on `profiles` already cover all columns.

3. Notes
- All additions use IF NOT EXISTS guard inside a DO block to be safe to re-run.
- No columns are dropped or modified; this is purely additive.
*/

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='xp') THEN
    ALTER TABLE profiles ADD COLUMN xp int NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='forca') THEN
    ALTER TABLE profiles ADD COLUMN forca int NOT NULL DEFAULT 10;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='resistencia') THEN
    ALTER TABLE profiles ADD COLUMN resistencia int NOT NULL DEFAULT 10;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='disciplina') THEN
    ALTER TABLE profiles ADD COLUMN disciplina int NOT NULL DEFAULT 10;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='streak') THEN
    ALTER TABLE profiles ADD COLUMN streak int NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='best_streak') THEN
    ALTER TABLE profiles ADD COLUMN best_streak int NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='checkins_total') THEN
    ALTER TABLE profiles ADD COLUMN checkins_total int NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='treinos_total') THEN
    ALTER TABLE profiles ADD COLUMN treinos_total int NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='historico_dias') THEN
    ALTER TABLE profiles ADD COLUMN historico_dias jsonb NOT NULL DEFAULT '{}'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='fotos_evolucao') THEN
    ALTER TABLE profiles ADD COLUMN fotos_evolucao jsonb NOT NULL DEFAULT '{}'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='objetivo') THEN
    ALTER TABLE profiles ADD COLUMN objetivo text DEFAULT 'Saúde';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='photo_url') THEN
    ALTER TABLE profiles ADD COLUMN photo_url text DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='data_ultima_atividade') THEN
    ALTER TABLE profiles ADD COLUMN data_ultima_atividade date;
  END IF;
END $$;
