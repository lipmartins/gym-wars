/*
# Clan membership management functions

SECURITY DEFINER functions that let a clan leader add/remove members.
The leader can update groups.membros directly (RLS allows adm to UPDATE groups),
but cannot update another user's profiles.grupos array (RLS only allows auth.uid() = id).
These functions run as owner and bypass RLS, but verify the caller is the group's adm.

Functions:
- add_clan_member(p_group_id uuid, p_nickname text): adds a user to a clan
- remove_clan_member(p_group_id uuid, p_nickname text): removes a user from a clan
*/

CREATE OR REPLACE FUNCTION add_clan_member(p_group_id uuid, p_nickname text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_adm text;
  v_caller_nick text;
  v_target_uid uuid;
  v_target_grupos text[];
BEGIN
  -- Get the group's admin
  SELECT adm INTO v_adm FROM groups WHERE id = p_group_id;
  IF v_adm IS NULL THEN
    RAISE EXCEPTION 'Group not found';
  END IF;

  -- Get the caller's nickname
  SELECT nickname INTO v_caller_nick FROM profiles WHERE id = auth.uid();
  IF v_caller_nick IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Verify caller is the group's admin
  IF v_caller_nick <> v_adm THEN
    RAISE EXCEPTION 'Only the clan leader can add members';
  END IF;

  -- Find the target user by nickname
  SELECT id, grupos INTO v_target_uid, v_target_grupos FROM profiles WHERE nickname = p_nickname;
  IF v_target_uid IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  -- Add member to group
  UPDATE groups
  SET membros = ARRAY(SELECT DISTINCT unnest(membros || p_nickname))
  WHERE id = p_group_id;

  -- Add group to user's grupos array
  UPDATE profiles
  SET grupos = ARRAY(SELECT DISTINCT unnest(coalesce(grupos, ARRAY[]::text[]) || p_group_id::text))
  WHERE id = v_target_uid;
END;
$$;

REVOKE EXECUTE ON FUNCTION add_clan_member FROM anon;
GRANT EXECUTE ON FUNCTION add_clan_member TO authenticated;


CREATE OR REPLACE FUNCTION remove_clan_member(p_group_id uuid, p_nickname text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_adm text;
  v_caller_nick text;
  v_target_uid uuid;
  v_target_grupos text[];
BEGIN
  -- Get the group's admin
  SELECT adm INTO v_adm FROM groups WHERE id = p_group_id;
  IF v_adm IS NULL THEN
    RAISE EXCEPTION 'Group not found';
  END IF;

  -- Get the caller's nickname
  SELECT nickname INTO v_caller_nick FROM profiles WHERE id = auth.uid();
  IF v_caller_nick IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Verify caller is the group's admin
  IF v_caller_nick <> v_adm THEN
    RAISE EXCEPTION 'Only the clan leader can remove members';
  END IF;

  -- Find the target user by nickname
  SELECT id, grupos INTO v_target_uid, v_target_grupos FROM profiles WHERE nickname = p_nickname;
  IF v_target_uid IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  -- Remove member from group
  UPDATE groups
  SET membros = ARRAY(SELECT unnest(membros) EXCEPT SELECT p_nickname)
  WHERE id = p_group_id;

  -- Remove group from user's grupos array
  UPDATE profiles
  SET grupos = ARRAY(SELECT unnest(coalesce(grupos, ARRAY[]::text[])) EXCEPT SELECT p_group_id::text)
  WHERE id = v_target_uid;
END;
$$;

REVOKE EXECUTE ON FUNCTION remove_clan_member FROM anon;
GRANT EXECUTE ON FUNCTION remove_clan_member TO authenticated;
