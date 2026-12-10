-- DB-CAT-LOOKUP-v0-15-0: the read-only catalog contract used by Module 3.
-- These functions deliberately expose no audit or creator metadata.
BEGIN;

CREATE OR REPLACE FUNCTION public.jg_terminal_catalog_guard()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  uid uuid := auth.uid();
  sid uuid;
  terminal_id uuid;
BEGIN
  IF auth.jwt()->>'role' IS DISTINCT FROM 'authenticated'
     OR auth.jwt()->>'is_anonymous' IS DISTINCT FROM 'true'
     OR coalesce(auth.jwt()->>'session_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  THEN
    RAISE SQLSTATE 'PT401' USING MESSAGE = 'Terminal session required';
  END IF;
  sid := (auth.jwt()->>'session_id')::uuid;

  IF NOT EXISTS (
    SELECT 1 FROM auth.sessions s
    JOIN auth.users u ON u.id = s.user_id
    WHERE s.id = sid AND s.user_id = uid AND u.is_anonymous
      AND (s.not_after IS NULL OR s.not_after > clock_timestamp())
  ) THEN
    RAISE SQLSTATE 'PT401' USING MESSAGE = 'Terminal session required';
  END IF;

  SELECT t.id INTO terminal_id
    FROM public.terminals t
    JOIN jg_private.terminal_sessions ts
      ON ts.terminal_id = t.id AND ts.auth_user_id = t.auth_user_id
   WHERE t.auth_user_id = uid AND t.active AND t.revoked_at IS NULL
     AND ts.session_id = sid AND ts.revoked_at IS NULL;
  IF terminal_id IS NOT NULL THEN RETURN terminal_id; END IF;

  IF EXISTS (
    SELECT 1 FROM public.terminals t
    WHERE t.auth_user_id = uid AND (t.revoked_at IS NOT NULL OR NOT t.active)
  ) THEN
    RAISE SQLSTATE 'PT403' USING MESSAGE = 'Terminal revoked';
  END IF;
  RAISE SQLSTATE 'PT401' USING MESSAGE = 'Terminal session required';
END;
$$;

CREATE OR REPLACE FUNCTION public.jg_terminal_catalog_lookup(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  ignored_terminal_id uuid;
  result jsonb;
BEGIN
  ignored_terminal_id := public.jg_terminal_catalog_guard();
  IF p_code IS NULL OR btrim(p_code) = '' THEN
    RAISE SQLSTATE 'PT400' USING MESSAGE = 'Catalog code required';
  END IF;

  SELECT jsonb_build_object(
    'status', 'found',
    'product', jsonb_build_object(
      'id', p.id, 'name', p.name, 'baseUnit', p.base_unit,
      'controlMode', p.control_mode, 'storageType', p.storage_type
    ),
    'presentation', jsonb_build_object(
      'id', pp.id, 'kind', pp.kind, 'description', pp.description,
      -- Unit presentations own their default content.  `unit` is only the
      -- contained presentation of a pack, so reading from it made every
      -- unit lookup report null despite a configured content quantity.
      'brand', b.name, 'defaultContent', pp.default_content,
      'containedQuantity', pp.contained_quantity,
      'baseQuantity', CASE
        WHEN pp.kind = 'unit' THEN pp.default_content
        WHEN unit.default_content IS NULL THEN NULL
        ELSE unit.default_content * pp.contained_quantity
      END
    )
  ) INTO result
  FROM public.presentation_barcodes pb
  JOIN public.product_presentations pp ON pp.id = pb.presentation_id AND pp.active
  JOIN public.products p ON p.id = pp.product_id AND p.active
  LEFT JOIN public.brands b ON b.id = pp.brand_id AND b.active
  LEFT JOIN public.product_presentations unit ON unit.id = pp.contained_presentation_id
    AND unit.kind = 'unit' AND unit.active
  WHERE pb.code = btrim(p_code) AND pb.active;

  RETURN coalesce(result, jsonb_build_object('status', 'not_found'));
END;
$$;

CREATE OR REPLACE FUNCTION public.jg_terminal_catalog_search(p_query text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  ignored_terminal_id uuid;
  normalized_query text;
BEGIN
  ignored_terminal_id := public.jg_terminal_catalog_guard();
  IF p_query IS NULL OR btrim(p_query) = '' THEN
    RAISE SQLSTATE 'PT400' USING MESSAGE = 'Catalog search required';
  END IF;
  normalized_query := replace(replace(replace(public.jg_catalog_normalize_name(btrim(p_query)), chr(92), chr(92) || chr(92)), '%', chr(92) || '%'), '_', chr(92) || '_');

  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'baseUnit', p.base_unit,
      'controlMode', p.control_mode, 'storageType', p.storage_type
    -- Use the same case- and accent-insensitive representation used for
    -- matching. This keeps manual selection ordering stable across database
    -- collations; UUID provides a deterministic tie-breaker.
    ) ORDER BY public.jg_catalog_normalize_name(p.name), p.id)
    FROM public.products p
    WHERE p.active
      -- Every typed word must appear in the name, in any order: "leite 2ded" finds
      -- "Leite Integral 2ded...". A plain substring of the whole query would not.
      AND NOT EXISTS (
        SELECT 1
        FROM unnest(regexp_split_to_array(btrim(normalized_query), '\s+')) AS word
        WHERE word <> ''
          AND public.jg_catalog_normalize_name(p.name) NOT LIKE '%' || word || '%' ESCAPE chr(92)
      )
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.jg_terminal_catalog_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.jg_terminal_catalog_lookup(text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.jg_terminal_catalog_search(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.jg_terminal_catalog_lookup(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.jg_terminal_catalog_search(text) TO authenticated;

COMMIT;
