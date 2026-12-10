-- DB-TERM-LOCATIONS-v0-15-0: terminal location selection and read models.
BEGIN;

CREATE OR REPLACE FUNCTION public.jg_admin_create_terminal_with_code(
  p_name text, p_correlation_id uuid, p_default_location_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb; terminal_id uuid;
BEGIN
  IF p_default_location_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.storage_locations WHERE id = p_default_location_id AND active) THEN
    RAISE EXCEPTION 'Active location required' USING ERRCODE = '23503';
  END IF;
  result := public.jg_admin_create_terminal_with_code(p_name, p_correlation_id);
  terminal_id := (result->>'terminalId')::uuid;
  UPDATE public.terminals SET default_location_id = p_default_location_id WHERE id = terminal_id;
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.jg_admin_create_terminal_with_code(text,uuid,uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.jg_admin_create_terminal_with_code(text,uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.jg_admin_list_terminals(p_search text, p_status text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR (auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'false' OR public.jg_is_admin() IS DISTINCT FROM true THEN RAISE insufficient_privilege; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'name', t.name, 'status', CASE WHEN t.revoked_at IS NOT NULL THEN 'revoked' WHEN t.active THEN 'active' ELSE 'awaiting_activation' END,
    'defaultLocationId', t.default_location_id, 'defaultLocationName', l.name, 'defaultLocationType', l.storage_type,
    'defaultLocationTerminalCount', (SELECT count(*) FROM public.terminals tx WHERE tx.default_location_id = t.default_location_id)
  ) ORDER BY CASE WHEN t.revoked_at IS NOT NULL THEN 2 WHEN t.active THEN 1 ELSE 0 END, lower(t.name), t.id), '[]'::jsonb)
  FROM public.terminals t LEFT JOIN public.storage_locations l ON l.id = t.default_location_id
  WHERE strpos(lower(t.name), lower(coalesce(p_search, ''))) > 0
    AND (p_status IS NULL OR p_status = CASE WHEN t.revoked_at IS NOT NULL THEN 'revoked' WHEN t.active THEN 'active' ELSE 'awaiting_activation' END));
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_get_terminal(p_terminal_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR (auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'false' OR public.jg_is_admin() IS DISTINCT FROM true THEN RAISE insufficient_privilege; END IF;
  RETURN (SELECT jsonb_build_object('id', t.id, 'name', t.name,
    'status', CASE WHEN t.revoked_at IS NOT NULL THEN 'revoked' WHEN t.active THEN 'active' ELSE 'awaiting_activation' END,
    'defaultLocationId', t.default_location_id, 'defaultLocationName', l.name, 'defaultLocationType', l.storage_type)
    FROM public.terminals t LEFT JOIN public.storage_locations l ON l.id = t.default_location_id WHERE t.id = p_terminal_id);
END; $$;

COMMIT;
