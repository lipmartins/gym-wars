/*
# Gym Wars — Trigger para Atualização Automática de Streak, XP e Atributos RPG
*/

-- 1. FUNÇÃO DA TRIGGER
CREATE OR REPLACE FUNCTION public.process_checkin_rpg_rewards()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_last_activity date;
  v_current_streak int;
  v_best_streak int;
  v_new_streak int;
  v_today date := CURRENT_DATE;
  v_xp_reward int := 100;      -- XP concedido por check-in/treino
  v_forca_gain int := 2;       -- Ganho de força por treino
  v_resistencia_gain int := 1; -- Ganho de resistência por treino
BEGIN
  -- Identifica o usuário dono do nickname da mensagem
  SELECT id, data_ultima_atividade, streak, best_streak
  INTO v_user_id, v_last_activity, v_current_streak, v_best_streak
  FROM public.profiles
  WHERE nickname = NEW.nickname;

  -- Se o perfil existir e a mensagem contiver uma foto (check-in de treino válido)
  IF v_user_id IS NOT NULL AND NEW.foto IS NOT NULL AND NEW.foto <> '' THEN

    -- Se já realizou atividade hoje, não recalcula o streak (evita múltiplos check-ins no mesmo dia)
    IF v_last_activity = v_today THEN
      RETURN NEW;
    END IF;

    -- Lógica de manutenção/quebra de Streak
    IF v_last_activity IS NULL THEN
      -- Primeiro treino
      v_new_streak := 1;
    ELSIF v_last_activity = v_today - INTERVAL '1 day' THEN
      -- Treinou ontem: incrementa streak
      v_new_streak := v_current_streak + 1;
    ELSE
      -- Perdeu um ou mais dias: reseta streak para 1
      v_new_streak := 1;
    END IF;

    -- Atualiza o recorde pessoal de streak, se for o caso
    IF v_new_streak > v_best_streak THEN
      v_best_streak := v_new_streak;
    END IF;

    -- Atualiza as métricas do perfil
    UPDATE public.profiles
    SET 
      xp = xp + v_xp_reward,
      forca = forca + v_forca_gain,
      resistencia = resistencia + v_resistencia_gain,
      streak = v_new_streak,
      best_streak = v_best_streak,
      checkins_total = checkins_total + 1,
      treinos_total = treinos_total + 1,
      pontos_hoje = pontos_hoje + v_xp_reward,
      pontos_mes_atual = pontos_mes_atual + v_xp_reward,
      data_ultima_atividade = v_today,
      historico_dias = jsonb_set(
        COALESCE(historico_dias, '{}'::jsonb),
        ARRAY[v_today::text],
        '"treinou"'::jsonb
      )
    WHERE id = v_user_id;

  END IF;

  RETURN NEW;
END;
$$;

-- 2. CRIAÇÃO DA TRIGGER
DROP TRIGGER IF EXISTS trg_process_checkin_rpg ON public.group_messages;

CREATE TRIGGER trg_process_checkin_rpg
  AFTER INSERT ON public.group_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.process_checkin_rpg_rewards();
