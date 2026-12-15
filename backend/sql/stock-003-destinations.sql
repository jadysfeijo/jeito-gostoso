-- DB-STOCK-DESTINATIONS-v0-15-0: audited withdrawal destination API.
BEGIN;

CREATE OR REPLACE FUNCTION public.jg_admin_list_withdrawal_destinations()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL
     OR (auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'false'
     OR public.jg_is_admin() IS DISTINCT FROM true THEN
    RAISE insufficient_privilege;
  END IF;

  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', d.id, 'name', d.name, 'active', d.active
    ) ORDER BY lower(d.name), d.id), '[]'::jsonb)
    FROM public.withdrawal_destinations d
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.jg_admin_create_withdrawal_destination(
  p_name text, p_idempotency_key uuid, p_correlation_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE destination public.withdrawal_destinations; result jsonb; old jsonb;
BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key, p_correlation_id);
  old := jg_private.catalog_begin(p_idempotency_key, 'create_withdrawal_destination',
    jsonb_build_object('name', btrim(p_name)));
  IF old IS NOT NULL THEN RETURN old; END IF;
  INSERT INTO public.withdrawal_destinations(name) VALUES (btrim(p_name)) RETURNING * INTO destination;
  result := jsonb_build_object('id', destination.id, 'entity', 'withdrawal_destination');
  PERFORM jg_private.catalog_audit('stock_withdrawal_destination_created', p_correlation_id,
    'withdrawal_destination', destination.id, NULL, to_jsonb(destination));
  PERFORM jg_private.catalog_finish(p_idempotency_key, result);
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.jg_admin_edit_withdrawal_destination(
  p_destination_id uuid, p_name text, p_idempotency_key uuid, p_correlation_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE beforev jsonb; afterv jsonb; result jsonb; old jsonb;
BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key, p_correlation_id);
  old := jg_private.catalog_begin(p_idempotency_key, 'edit_withdrawal_destination',
    jsonb_build_object('id', p_destination_id, 'name', btrim(p_name)));
  IF old IS NOT NULL THEN RETURN old; END IF;
  SELECT to_jsonb(d) INTO beforev FROM public.withdrawal_destinations d
    WHERE d.id = p_destination_id FOR UPDATE;
  IF beforev IS NULL THEN RAISE EXCEPTION 'Withdrawal destination not found' USING ERRCODE = 'P0002'; END IF;
  UPDATE public.withdrawal_destinations
     SET name = btrim(p_name), version = version + 1, updated_at = now()
   WHERE id = p_destination_id
   RETURNING to_jsonb(withdrawal_destinations.*) INTO afterv;
  result := jsonb_build_object('id', p_destination_id, 'entity', 'withdrawal_destination');
  PERFORM jg_private.catalog_audit('stock_withdrawal_destination_updated', p_correlation_id,
    'withdrawal_destination', p_destination_id, beforev, afterv);
  PERFORM jg_private.catalog_finish(p_idempotency_key, result);
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.jg_admin_set_withdrawal_destination_active(
  p_destination_id uuid, p_active boolean, p_idempotency_key uuid, p_correlation_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE beforev jsonb; afterv jsonb; result jsonb; old jsonb;
BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key, p_correlation_id);
  old := jg_private.catalog_begin(p_idempotency_key, 'set_withdrawal_destination_active',
    jsonb_build_object('id', p_destination_id, 'active', p_active));
  IF old IS NOT NULL THEN RETURN old; END IF;
  SELECT to_jsonb(d) INTO beforev FROM public.withdrawal_destinations d
    WHERE d.id = p_destination_id FOR UPDATE;
  IF beforev IS NULL THEN RAISE EXCEPTION 'Withdrawal destination not found' USING ERRCODE = 'P0002'; END IF;
  UPDATE public.withdrawal_destinations
     SET active = p_active, version = version + 1, updated_at = now()
   WHERE id = p_destination_id
   RETURNING to_jsonb(withdrawal_destinations.*) INTO afterv;
  result := jsonb_build_object('id', p_destination_id, 'entity', 'withdrawal_destination', 'active', p_active);
  PERFORM jg_private.catalog_audit('stock_withdrawal_destination_active_changed', p_correlation_id,
    'withdrawal_destination', p_destination_id, beforev, afterv);
  PERFORM jg_private.catalog_finish(p_idempotency_key, result);
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.jg_terminal_list_withdrawal_destinations()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE sid uuid; mapped_terminal uuid;
BEGIN
  IF auth.uid() IS NULL
     OR (auth.jwt() ->> 'role') IS DISTINCT FROM 'authenticated'
     OR (auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'true'
     OR (auth.jwt() ->> 'session_id') IS NULL
     OR (auth.jwt() ->> 'session_id') !~* '^[0-9a-f-]{36}$' THEN
    RAISE SQLSTATE 'PT401' USING MESSAGE = 'Invalid device session';
  END IF;
  sid := (auth.jwt() ->> 'session_id')::uuid;
  SELECT t.id INTO mapped_terminal
    FROM public.terminals t
    JOIN jg_private.terminal_sessions s ON s.terminal_id = t.id AND s.auth_user_id = t.auth_user_id
    JOIN auth.sessions a ON a.id = s.session_id AND a.user_id = s.auth_user_id
    WHERE t.auth_user_id = auth.uid() AND s.session_id = sid AND s.revoked_at IS NULL
      AND (a.not_after IS NULL OR a.not_after > statement_timestamp());
  IF mapped_terminal IS NULL THEN
    RAISE SQLSTATE 'PT401' USING MESSAGE = 'Invalid device session';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.terminals t WHERE t.id = mapped_terminal AND t.active AND t.revoked_at IS NULL) THEN
    RAISE SQLSTATE 'PT403' USING MESSAGE = 'Terminal is not active';
  END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name)
      ORDER BY lower(d.name), d.id), '[]'::jsonb)
    FROM public.withdrawal_destinations d WHERE d.active
  );
END;
$$;

REVOKE ALL ON FUNCTION public.jg_admin_list_withdrawal_destinations() FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.jg_admin_create_withdrawal_destination(text, uuid, uuid), public.jg_admin_edit_withdrawal_destination(uuid, text, uuid, uuid), public.jg_admin_set_withdrawal_destination_active(uuid, boolean, uuid, uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.jg_terminal_list_withdrawal_destinations() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.jg_admin_list_withdrawal_destinations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.jg_admin_create_withdrawal_destination(text, uuid, uuid), public.jg_admin_edit_withdrawal_destination(uuid, text, uuid, uuid), public.jg_admin_set_withdrawal_destination_active(uuid, boolean, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.jg_terminal_list_withdrawal_destinations() TO authenticated;

COMMIT;
