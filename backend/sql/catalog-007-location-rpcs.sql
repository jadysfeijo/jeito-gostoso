-- DB-CAT-LOCATIONS-RPC-v0-15-0: audited, transactional location mutations.
BEGIN;

CREATE OR REPLACE FUNCTION public.jg_admin_create_location(
  p_name text, p_storage_type text, p_idempotency_key uuid, p_correlation_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.storage_locations; result jsonb; old jsonb;
BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key, p_correlation_id);
  old := jg_private.catalog_begin(p_idempotency_key, 'create_location', jsonb_build_object('name', btrim(p_name), 'storage_type', p_storage_type));
  IF old IS NOT NULL THEN RETURN old; END IF;
  INSERT INTO public.storage_locations(name, storage_type) VALUES (btrim(p_name), p_storage_type) RETURNING * INTO r;
  result := jsonb_build_object('id', r.id, 'entity', 'location');
  PERFORM jg_private.catalog_audit('catalog_location_created', p_correlation_id, 'location', r.id, NULL, to_jsonb(r));
  PERFORM jg_private.catalog_finish(p_idempotency_key, result); RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_edit_location(
  p_location_id uuid, p_name text, p_storage_type text, p_idempotency_key uuid, p_correlation_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE beforev jsonb; afterv jsonb; result jsonb; old jsonb;
BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key, p_correlation_id);
  old := jg_private.catalog_begin(p_idempotency_key, 'edit_location', jsonb_build_object('id', p_location_id, 'name', btrim(p_name), 'storage_type', p_storage_type));
  IF old IS NOT NULL THEN RETURN old; END IF;
  SELECT to_jsonb(x) INTO beforev FROM public.storage_locations x WHERE id = p_location_id FOR UPDATE;
  IF beforev IS NULL THEN RAISE EXCEPTION 'Location not found' USING ERRCODE = 'P0002'; END IF;
  UPDATE public.storage_locations SET name = btrim(p_name), storage_type = p_storage_type, version = version + 1, updated_at = now()
    WHERE id = p_location_id RETURNING to_jsonb(storage_locations.*) INTO afterv;
  result := jsonb_build_object('id', p_location_id, 'entity', 'location');
  PERFORM jg_private.catalog_audit('catalog_location_updated', p_correlation_id, 'location', p_location_id, beforev, afterv);
  PERFORM jg_private.catalog_finish(p_idempotency_key, result); RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_set_location_active(
  p_location_id uuid, p_active boolean, p_idempotency_key uuid, p_correlation_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE beforev jsonb; afterv jsonb; result jsonb; old jsonb;
BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key, p_correlation_id);
  old := jg_private.catalog_begin(p_idempotency_key, 'set_location_active', jsonb_build_object('id', p_location_id, 'active', p_active));
  IF old IS NOT NULL THEN RETURN old; END IF;
  SELECT to_jsonb(x) INTO beforev FROM public.storage_locations x WHERE id = p_location_id FOR UPDATE;
  IF beforev IS NULL THEN RAISE EXCEPTION 'Location not found' USING ERRCODE = 'P0002'; END IF;
  UPDATE public.storage_locations SET active = p_active, version = version + 1, updated_at = now()
    WHERE id = p_location_id RETURNING to_jsonb(storage_locations.*) INTO afterv;
  result := jsonb_build_object('id', p_location_id, 'entity', 'location', 'active', p_active);
  PERFORM jg_private.catalog_audit('catalog_location_active_changed', p_correlation_id, 'location', p_location_id, beforev, afterv);
  PERFORM jg_private.catalog_finish(p_idempotency_key, result); RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_set_terminal_default_location(
  p_terminal_id uuid, p_location_id uuid, p_correlation_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE beforev jsonb; afterv jsonb;
BEGIN
  IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required' USING ERRCODE = '42501'; END IF;
  SELECT to_jsonb(t) INTO beforev FROM public.terminals t WHERE id = p_terminal_id FOR UPDATE;
  IF beforev IS NULL THEN RAISE EXCEPTION 'Terminal not found' USING ERRCODE = 'P0002'; END IF;
  IF p_location_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.storage_locations WHERE id = p_location_id AND active) THEN
    RAISE EXCEPTION 'Active location required' USING ERRCODE = '23503';
  END IF;
  UPDATE public.terminals SET default_location_id = p_location_id WHERE id = p_terminal_id
    RETURNING to_jsonb(terminals.*) INTO afterv;
  PERFORM jg_private.write_audit('terminal_default_location_changed', p_correlation_id, NULL, auth.uid(), p_terminal_id, NULL, NULL,
    jsonb_build_object('before', beforev, 'after', afterv));
  RETURN jsonb_build_object('id', p_terminal_id, 'entity', 'terminal', 'defaultLocationId', p_location_id);
END; $$;

REVOKE ALL ON FUNCTION public.jg_admin_create_location(text,text,uuid,uuid), public.jg_admin_edit_location(uuid,text,text,uuid,uuid), public.jg_admin_set_location_active(uuid,boolean,uuid,uuid), public.jg_admin_set_terminal_default_location(uuid,uuid,uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.jg_admin_create_location(text,text,uuid,uuid), public.jg_admin_edit_location(uuid,text,text,uuid,uuid), public.jg_admin_set_location_active(uuid,boolean,uuid,uuid), public.jg_admin_set_terminal_default_location(uuid,uuid,uuid) TO authenticated;

COMMIT;
