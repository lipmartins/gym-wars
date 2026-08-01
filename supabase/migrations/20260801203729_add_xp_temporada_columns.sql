/*
# Add xp_temporada and mes_temporada columns to profiles

The app uses xp_temporada / mes_temporada for monthly ranking resets,
but the original schema only had pontos_mes_atual / mes_atual.
This adds the missing columns to match the app code.
*/

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='xp_temporada') THEN
    ALTER TABLE profiles ADD COLUMN xp_temporada int NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='mes_temporada') THEN
    ALTER TABLE profiles ADD COLUMN mes_temporada text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='historico_fotos') THEN
    ALTER TABLE profiles ADD COLUMN historico_fotos jsonb NOT NULL DEFAULT '[]'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='evolucao_corporal') THEN
    ALTER TABLE profiles ADD COLUMN evolucao_corporal jsonb NOT NULL DEFAULT '[]'::jsonb;
  END IF;
END $$;

-- Backfill mes_temporada for existing rows
UPDATE profiles SET mes_temporada = to_char(now(), 'YYYY-MM') WHERE mes_temporada IS NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_xp_temporada ON profiles(xp_temporada DESC);
