-- DB-CAT-RPC-ADMIN-v0-15-0: preserve product conversion fields after a
-- presentation has been used by a stock operation. This is a new migration
-- because catalog-003 may already have been applied in another environment.
BEGIN;

CREATE OR REPLACE FUNCTION public.jg_admin_edit_product(
  p_product_id uuid,
  p_name text,
  p_category_id uuid,
  p_base_unit text,
  p_control_mode text,
  p_storage_type text,
  p_min_stock bigint,
  p_idempotency_key uuid,
  p_correlation_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  b jsonb;
  a jsonb;
  outv jsonb;
  old jsonb;
BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key, p_correlation_id);
  old := jg_private.catalog_begin(
    p_idempotency_key,
    'edit_product',
    jsonb_build_object(
      'id', p_product_id,
      'name', btrim(p_name),
      'category_id', p_category_id,
      'base_unit', p_base_unit,
      'control_mode', p_control_mode,
      'storage_type', p_storage_type,
      'min_stock', p_min_stock
    )
  );
  IF old IS NOT NULL THEN RETURN old; END IF;

  -- Lock the product row before checking presentations. Product mutations and
  -- stock operations must use this row as their serialization point.
  SELECT to_jsonb(x) INTO b
    FROM public.products x
   WHERE x.id = p_product_id
   FOR UPDATE;
  IF b IS NULL THEN
    RAISE EXCEPTION 'Product not found' USING ERRCODE = 'P0002';
  END IF;

  IF (
    (b->>'base_unit') IS DISTINCT FROM p_base_unit
    OR (b->>'control_mode') IS DISTINCT FROM p_control_mode
  ) AND EXISTS (
    SELECT 1
      FROM public.product_presentations pp
     WHERE pp.product_id = p_product_id
       AND pp.conversion_locked_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Product unit or control mode is locked' USING ERRCODE = '55000';
  END IF;

  UPDATE public.products
     SET name = btrim(p_name),
         category_id = p_category_id,
         base_unit = p_base_unit,
         control_mode = p_control_mode,
         storage_type = p_storage_type,
         min_stock = p_min_stock,
         version = version + 1,
         updated_at = now()
   WHERE id = p_product_id
   RETURNING to_jsonb(products.*) INTO a;

  outv := jsonb_build_object('id', p_product_id, 'entity', 'product');
  PERFORM jg_private.catalog_audit(
    'catalog_product_updated', p_correlation_id, 'product', p_product_id, b, a
  );
  PERFORM jg_private.catalog_finish(p_idempotency_key, outv);
  RETURN outv;
END;
$$;

ALTER FUNCTION public.jg_admin_edit_product(
  uuid, text, uuid, text, text, text, bigint, uuid, uuid
) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.jg_admin_edit_product(
  uuid, text, uuid, text, text, text, bigint, uuid, uuid
) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.jg_admin_edit_product(
  uuid, text, uuid, text, text, text, bigint, uuid, uuid
) TO authenticated;

COMMIT;
