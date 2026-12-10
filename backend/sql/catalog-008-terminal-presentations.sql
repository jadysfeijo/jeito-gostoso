-- DB-CAT-TERM-PRESENTATIONS: terminal-safe catalog presentation and picker views.
BEGIN;

CREATE OR REPLACE FUNCTION public.jg_terminal_catalog_presentations(p_product_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  ignored_terminal_id uuid;
BEGIN
  ignored_terminal_id := public.jg_terminal_catalog_guard();
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', pp.id,
      'kind', pp.kind,
      'description', pp.description,
      'brand', b.name,
      'defaultContent', pp.default_content,
      'containedQuantity', pp.contained_quantity,
      'baseQuantity', CASE
        WHEN pp.kind = 'unit' THEN pp.default_content
        WHEN unit.default_content IS NULL THEN NULL
        ELSE unit.default_content * pp.contained_quantity
      END,
      'barcodeCount', (
        SELECT count(*)::integer FROM public.presentation_barcodes pb
        WHERE pb.presentation_id = pp.id AND pb.active
      )
    ) ORDER BY CASE WHEN pp.kind = 'unit' THEN 0 ELSE 1 END, pp.description, pp.id)
    FROM public.product_presentations pp
    JOIN public.products p ON p.id = pp.product_id AND p.active
    LEFT JOIN public.brands b ON b.id = pp.brand_id AND b.active
    LEFT JOIN public.product_presentations unit ON unit.id = pp.contained_presentation_id
      AND unit.kind = 'unit' AND unit.active
    WHERE pp.product_id = p_product_id AND pp.active
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.jg_terminal_catalog_presentations(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.jg_terminal_catalog_presentations(uuid) TO authenticated;

-- The optional lookup enrichment is deliberately limited to the contained
-- unit's display data; administrative fields remain outside the contract.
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
    'product', jsonb_build_object('id', p.id, 'name', p.name, 'baseUnit', p.base_unit,
      'controlMode', p.control_mode, 'storageType', p.storage_type),
    'presentation', jsonb_build_object('id', pp.id, 'kind', pp.kind, 'description', pp.description,
      'brand', b.name, 'defaultContent', pp.default_content, 'containedQuantity', pp.contained_quantity,
      'baseQuantity', CASE WHEN pp.kind = 'unit' THEN pp.default_content
        WHEN unit.default_content IS NULL THEN NULL ELSE unit.default_content * pp.contained_quantity END)
      || CASE WHEN pp.kind = 'pack' THEN jsonb_build_object('containedPresentation', jsonb_build_object(
        'name', unit.description, 'content', unit.default_content)) ELSE '{}'::jsonb END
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

REVOKE ALL ON FUNCTION public.jg_terminal_catalog_lookup(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.jg_terminal_catalog_lookup(text) TO authenticated;
COMMIT;
