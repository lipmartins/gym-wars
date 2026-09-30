/*
# Clan deletion management function

SECURITY DEFINER function that allows a clan leader (adm) to delete a group completely.
It cleans up references in profiles.grupos for all members, deletes group invites,
deletes group messages, and finally removes the group record.

Function:
- delete_clan(p_group_id uuid): removes the clan and all associated references
*/

CREATE OR REPLACE FUNCTION delete_clan(p_group_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_adm text;
  v_caller_nick text;
BEGIN
  -- 1. Verifica se o grupo existe e obtém o nickname do admin
  SELECT adm INTO v_adm FROM groups WHERE id = p_group_id;
  IF v_adm IS NULL THEN
    RAISE EXCEPTION 'Group not found';
  END IF;

  -- 2. Obtém o nickname do usuário autenticado que está chamando a função
  SELECT nickname INTO v_caller_nick FROM profiles WHERE id = auth.uid();
  IF v_caller_nick IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- 3. Valida se o chamador é de fato o líder do clã
  IF v_caller_nick <> v_adm THEN
    RAISE EXCEPTION 'Only the clan leader can delete this group';
  END IF;

  -- 4. Remove o ID do grupo do array 'grupos' no perfil de TODOS os membros que faziam parte
  UPDATE profiles
  SET grupos = array_remove(COALESCE(grupos, '{}'::text[]), p_group_id::text)
  WHERE p_group_id::text = ANY(COALESCE(grupos, '{}'::text[]));

  -- 5. Exclui convites pendentes associados ao grupo
  DELETE FROM group_invites
  WHERE group_id = p_group_id;

  -- 6. Exclui as mensagens do chat do grupo
  DELETE FROM group_messages
  WHERE group_id = p_group_id;

  -- 7. Exclui o registro principal na tabela groups
  DELETE FROM groups
  WHERE id = p_group_id;
END;
$$;

-- Permissões de execução
REVOKE EXECUTE ON FUNCTION delete_clan(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION delete_clan(uuid) TO authenticated;
