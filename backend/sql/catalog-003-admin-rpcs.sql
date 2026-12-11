-- DB-CAT-RPC-ADMIN-v0-15-0: audited administrative catalog mutations.
-- This migration is deliberately self contained: catalog tables have no DML
-- grants, and every public entry point checks the caller's admin claim.
BEGIN;

CREATE TABLE IF NOT EXISTS jg_private.catalog_mutation_keys (
  idempotency_key uuid PRIMARY KEY,
  operation text NOT NULL,
  request jsonb NOT NULL CHECK (jsonb_typeof(request) = 'object'),
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE jg_private.catalog_mutation_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE jg_private.catalog_mutation_keys FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION jg_private.catalog_admin_guard(p_key uuid, p_correlation uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_key IS NULL OR p_correlation IS NULL THEN
    RAISE EXCEPTION 'Idempotency key and correlation id are required' USING ERRCODE = '22023';
  END IF;
  IF NOT public.jg_is_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION jg_private.catalog_begin(p_key uuid, p_operation text, p_request jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  old jg_private.catalog_mutation_keys%ROWTYPE;
BEGIN
  -- Serialize retries sharing a key. Without a transaction-scoped lock, two
  -- concurrent first attempts can both observe a null result and execute the
  -- mutation independently instead of converging on one idempotent result.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_key::text, 0));
  INSERT INTO jg_private.catalog_mutation_keys(idempotency_key, operation, request)
    VALUES (p_key, p_operation, p_request) ON CONFLICT (idempotency_key) DO NOTHING;
  SELECT * INTO old FROM jg_private.catalog_mutation_keys WHERE idempotency_key = p_key;
  IF old.operation <> p_operation OR old.request IS DISTINCT FROM p_request THEN
    RAISE EXCEPTION 'Idempotency key was used for another request' USING ERRCODE = '23505';
  END IF;
  RETURN old.result;
END;
$$;

CREATE OR REPLACE FUNCTION jg_private.catalog_finish(p_key uuid, p_result jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE jg_private.catalog_mutation_keys SET result = p_result WHERE idempotency_key = p_key;
$$;

CREATE OR REPLACE FUNCTION jg_private.catalog_audit(
  p_event text, p_correlation uuid, p_entity text, p_id uuid,
  p_before jsonb, p_after jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM jg_private.write_audit(
    p_event, p_correlation, NULL, auth.uid(), NULL, NULL, NULL,
    jsonb_build_object('entity', p_entity, 'entity_id', p_id,
                       'before', p_before, 'after', p_after));
END;
$$;

CREATE OR REPLACE FUNCTION jg_private.catalog_barcode_valid(p_code text, p_symbology text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  s text := btrim(p_code);
  digits text;
  total integer := 0;
  i integer;
  expected integer;
BEGIN
  IF p_symbology = 'other' THEN RETURN length(s) > 0; END IF;
  IF p_symbology = 'ean8' THEN
    IF s !~ '^[0-9]{8}$' THEN RETURN false; END IF;
  ELSIF p_symbology = 'ean13' THEN
    IF s !~ '^[0-9]{13}$' THEN RETURN false; END IF;
  ELSIF p_symbology = 'upca' THEN
    IF s !~ '^[0-9]{12}$' THEN RETURN false; END IF;
  ELSIF p_symbology = 'gtin14' THEN
    IF s !~ '^[0-9]{14}$' THEN RETURN false; END IF;
  ELSE
    RETURN false;
  END IF;
  digits := left(s, length(s) - 1);
  FOR i IN REVERSE length(digits)..1 LOOP
    total := total + substring(digits, i, 1)::integer * CASE WHEN (length(digits) - i) % 2 = 0 THEN 3 ELSE 1 END;
  END LOOP;
  expected := (10 - total % 10) % 10;
  RETURN expected = right(s, 1)::integer;
END;
$$;

CREATE OR REPLACE FUNCTION public.jg_admin_create_category(p_name text, p_idempotency_key uuid, p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.product_categories; outv jsonb; old jsonb;
BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key, p_correlation_id);
  old := jg_private.catalog_begin(p_idempotency_key, 'create_category', jsonb_build_object('name', btrim(p_name)));
  IF old IS NOT NULL THEN RETURN old; END IF;
  INSERT INTO public.product_categories(name) VALUES (btrim(p_name)) RETURNING * INTO r;
  outv := jsonb_build_object('id', r.id, 'entity', 'category');
  PERFORM jg_private.catalog_audit('catalog_category_created', p_correlation_id, 'category', r.id, NULL, to_jsonb(r));
  PERFORM jg_private.catalog_finish(p_idempotency_key, outv); RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_edit_category(p_category_id uuid, p_name text, p_idempotency_key uuid, p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE beforev jsonb; afterv jsonb; outv jsonb; old jsonb;
BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key, p_correlation_id);
  old := jg_private.catalog_begin(p_idempotency_key, 'edit_category', jsonb_build_object('id', p_category_id, 'name', btrim(p_name)));
  IF old IS NOT NULL THEN RETURN old; END IF;
  SELECT to_jsonb(c) INTO beforev FROM public.product_categories c WHERE c.id = p_category_id FOR UPDATE;
  IF beforev IS NULL THEN RAISE EXCEPTION 'Category not found' USING ERRCODE = 'P0002'; END IF;
  UPDATE public.product_categories SET name = btrim(p_name), version = version + 1, updated_at = now() WHERE id = p_category_id RETURNING to_jsonb(product_categories.*) INTO afterv;
  outv := jsonb_build_object('id', p_category_id, 'entity', 'category');
  PERFORM jg_private.catalog_audit('catalog_category_updated', p_correlation_id, 'category', p_category_id, beforev, afterv);
  PERFORM jg_private.catalog_finish(p_idempotency_key, outv); RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_set_category_active(p_category_id uuid, p_active boolean, p_idempotency_key uuid, p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b jsonb; a jsonb; outv jsonb; old jsonb;
BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key, p_correlation_id);
  old := jg_private.catalog_begin(p_idempotency_key, 'set_category_active', jsonb_build_object('id', p_category_id, 'active', p_active)); IF old IS NOT NULL THEN RETURN old; END IF;
  SELECT to_jsonb(c) INTO b FROM public.product_categories c WHERE c.id = p_category_id FOR UPDATE; IF b IS NULL THEN RAISE EXCEPTION 'Category not found' USING ERRCODE='P0002'; END IF;
  UPDATE public.product_categories SET active=p_active, version=version+1, updated_at=now() WHERE id=p_category_id RETURNING to_jsonb(product_categories.*) INTO a;
  outv:=jsonb_build_object('id',p_category_id,'entity','category','active',p_active); PERFORM jg_private.catalog_audit('catalog_category_active_changed',p_correlation_id,'category',p_category_id,b,a); PERFORM jg_private.catalog_finish(p_idempotency_key,outv); RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_create_brand(p_name text, p_idempotency_key uuid, p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.brands; outv jsonb; old jsonb;
BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id); old:=jg_private.catalog_begin(p_idempotency_key,'create_brand',jsonb_build_object('name',btrim(p_name))); IF old IS NOT NULL THEN RETURN old; END IF;
  INSERT INTO public.brands(name) VALUES(btrim(p_name)) RETURNING * INTO r; outv:=jsonb_build_object('id',r.id,'entity','brand'); PERFORM jg_private.catalog_audit('catalog_brand_created',p_correlation_id,'brand',r.id,NULL,to_jsonb(r)); PERFORM jg_private.catalog_finish(p_idempotency_key,outv); RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_edit_brand(p_brand_id uuid,p_name text,p_idempotency_key uuid,p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b jsonb;a jsonb;outv jsonb;old jsonb; BEGIN
  PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id);old:=jg_private.catalog_begin(p_idempotency_key,'edit_brand',jsonb_build_object('id',p_brand_id,'name',btrim(p_name)));IF old IS NOT NULL THEN RETURN old;END IF;
  SELECT to_jsonb(x) INTO b FROM public.brands x WHERE id=p_brand_id FOR UPDATE;IF b IS NULL THEN RAISE EXCEPTION 'Brand not found' USING ERRCODE='P0002';END IF;
  UPDATE public.brands SET name=btrim(p_name),version=version+1,updated_at=now() WHERE id=p_brand_id RETURNING to_jsonb(brands.*) INTO a;outv:=jsonb_build_object('id',p_brand_id,'entity','brand');PERFORM jg_private.catalog_audit('catalog_brand_updated',p_correlation_id,'brand',p_brand_id,b,a);PERFORM jg_private.catalog_finish(p_idempotency_key,outv);RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_set_brand_active(p_brand_id uuid,p_active boolean,p_idempotency_key uuid,p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b jsonb;a jsonb;outv jsonb;old jsonb;BEGIN
 PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id);old:=jg_private.catalog_begin(p_idempotency_key,'set_brand_active',jsonb_build_object('id',p_brand_id,'active',p_active));IF old IS NOT NULL THEN RETURN old;END IF;SELECT to_jsonb(x) INTO b FROM public.brands x WHERE id=p_brand_id FOR UPDATE;IF b IS NULL THEN RAISE EXCEPTION 'Brand not found' USING ERRCODE='P0002';END IF;UPDATE public.brands SET active=p_active,version=version+1,updated_at=now() WHERE id=p_brand_id RETURNING to_jsonb(brands.*) INTO a;outv:=jsonb_build_object('id',p_brand_id,'entity','brand','active',p_active);PERFORM jg_private.catalog_audit('catalog_brand_active_changed',p_correlation_id,'brand',p_brand_id,b,a);PERFORM jg_private.catalog_finish(p_idempotency_key,outv);RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_create_product(p_name text,p_category_id uuid,p_base_unit text,p_control_mode text,p_storage_type text,p_min_stock bigint,p_idempotency_key uuid,p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.products;outv jsonb;old jsonb;BEGIN
 PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id);old:=jg_private.catalog_begin(p_idempotency_key,'create_product',jsonb_build_object('name',btrim(p_name),'category_id',p_category_id,'base_unit',p_base_unit,'control_mode',p_control_mode,'storage_type',p_storage_type,'min_stock',p_min_stock));IF old IS NOT NULL THEN RETURN old;END IF;
 INSERT INTO public.products(name,category_id,base_unit,control_mode,storage_type,min_stock)VALUES(btrim(p_name),p_category_id,p_base_unit,p_control_mode,p_storage_type,p_min_stock)RETURNING * INTO r;outv:=jsonb_build_object('id',r.id,'entity','product');PERFORM jg_private.catalog_audit('catalog_product_created',p_correlation_id,'product',r.id,NULL,to_jsonb(r));PERFORM jg_private.catalog_finish(p_idempotency_key,outv);RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_edit_product(p_product_id uuid,p_name text,p_category_id uuid,p_base_unit text,p_control_mode text,p_storage_type text,p_min_stock bigint,p_idempotency_key uuid,p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b jsonb;a jsonb;outv jsonb;old jsonb;BEGIN
 PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id);old:=jg_private.catalog_begin(p_idempotency_key,'edit_product',jsonb_build_object('id',p_product_id,'name',btrim(p_name),'category_id',p_category_id,'base_unit',p_base_unit,'control_mode',p_control_mode,'storage_type',p_storage_type,'min_stock',p_min_stock));IF old IS NOT NULL THEN RETURN old;END IF;SELECT to_jsonb(x) INTO b FROM public.products x WHERE id=p_product_id FOR UPDATE;IF b IS NULL THEN RAISE EXCEPTION 'Product not found' USING ERRCODE='P0002';END IF;
 UPDATE public.products SET name=btrim(p_name),category_id=p_category_id,base_unit=p_base_unit,control_mode=p_control_mode,storage_type=p_storage_type,min_stock=p_min_stock,version=version+1,updated_at=now() WHERE id=p_product_id RETURNING to_jsonb(products.*) INTO a;outv:=jsonb_build_object('id',p_product_id,'entity','product');PERFORM jg_private.catalog_audit('catalog_product_updated',p_correlation_id,'product',p_product_id,b,a);PERFORM jg_private.catalog_finish(p_idempotency_key,outv);RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_set_product_active(p_product_id uuid,p_active boolean,p_idempotency_key uuid,p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b jsonb;a jsonb;outv jsonb;old jsonb;BEGIN
 PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id);old:=jg_private.catalog_begin(p_idempotency_key,'set_product_active',jsonb_build_object('id',p_product_id,'active',p_active));IF old IS NOT NULL THEN RETURN old;END IF;SELECT to_jsonb(x) INTO b FROM public.products x WHERE id=p_product_id FOR UPDATE;IF b IS NULL THEN RAISE EXCEPTION 'Product not found' USING ERRCODE='P0002';END IF;UPDATE public.products SET active=p_active,version=version+1,updated_at=now() WHERE id=p_product_id RETURNING to_jsonb(products.*) INTO a;outv:=jsonb_build_object('id',p_product_id,'entity','product','active',p_active);PERFORM jg_private.catalog_audit('catalog_product_active_changed',p_correlation_id,'product',p_product_id,b,a);PERFORM jg_private.catalog_finish(p_idempotency_key,outv);RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_create_presentation(p_product_id uuid,p_brand_id uuid,p_description text,p_kind text,p_default_content bigint,p_contained_presentation_id uuid,p_contained_quantity integer,p_idempotency_key uuid,p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.product_presentations;outv jsonb;old jsonb;BEGIN
 PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id);old:=jg_private.catalog_begin(p_idempotency_key,'create_presentation',jsonb_build_object('product_id',p_product_id,'brand_id',p_brand_id,'description',btrim(p_description),'kind',p_kind,'default_content',p_default_content,'contained_presentation_id',p_contained_presentation_id,'contained_quantity',p_contained_quantity));IF old IS NOT NULL THEN RETURN old;END IF;
 INSERT INTO public.product_presentations(product_id,brand_id,description,kind,default_content,contained_presentation_id,contained_quantity)VALUES(p_product_id,p_brand_id,btrim(p_description),p_kind,p_default_content,p_contained_presentation_id,p_contained_quantity)RETURNING * INTO r;outv:=jsonb_build_object('id',r.id,'entity','presentation');PERFORM jg_private.catalog_audit('catalog_presentation_created',p_correlation_id,'presentation',r.id,NULL,to_jsonb(r));PERFORM jg_private.catalog_finish(p_idempotency_key,outv);RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_edit_presentation(p_presentation_id uuid,p_brand_id uuid,p_description text,p_default_content bigint,p_contained_presentation_id uuid,p_contained_quantity integer,p_idempotency_key uuid,p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b jsonb;a jsonb;outv jsonb;old jsonb;locked timestamptz;BEGIN
 PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id);old:=jg_private.catalog_begin(p_idempotency_key,'edit_presentation',jsonb_build_object('id',p_presentation_id,'brand_id',p_brand_id,'description',btrim(p_description),'default_content',p_default_content,'contained_presentation_id',p_contained_presentation_id,'contained_quantity',p_contained_quantity));IF old IS NOT NULL THEN RETURN old;END IF;SELECT to_jsonb(x),x.conversion_locked_at INTO b,locked FROM public.product_presentations x WHERE id=p_presentation_id FOR UPDATE;IF b IS NULL THEN RAISE EXCEPTION 'Presentation not found' USING ERRCODE='P0002';END IF;IF locked IS NOT NULL AND (b->>'default_content' IS DISTINCT FROM p_default_content::text OR b->>'contained_presentation_id' IS DISTINCT FROM p_contained_presentation_id::text OR b->>'contained_quantity' IS DISTINCT FROM p_contained_quantity::text) THEN RAISE EXCEPTION 'Presentation conversion is locked' USING ERRCODE='55000';END IF;
 UPDATE public.product_presentations SET brand_id=p_brand_id,description=btrim(p_description),default_content=p_default_content,contained_presentation_id=p_contained_presentation_id,contained_quantity=p_contained_quantity,version=version+1,updated_at=now() WHERE id=p_presentation_id RETURNING to_jsonb(product_presentations.*) INTO a;outv:=jsonb_build_object('id',p_presentation_id,'entity','presentation');PERFORM jg_private.catalog_audit('catalog_presentation_updated',p_correlation_id,'presentation',p_presentation_id,b,a);PERFORM jg_private.catalog_finish(p_idempotency_key,outv);RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_set_presentation_active(p_presentation_id uuid,p_active boolean,p_idempotency_key uuid,p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b jsonb;a jsonb;outv jsonb;old jsonb;BEGIN
 PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id);old:=jg_private.catalog_begin(p_idempotency_key,'set_presentation_active',jsonb_build_object('id',p_presentation_id,'active',p_active));IF old IS NOT NULL THEN RETURN old;END IF;SELECT to_jsonb(x) INTO b FROM public.product_presentations x WHERE id=p_presentation_id FOR UPDATE;IF b IS NULL THEN RAISE EXCEPTION 'Presentation not found' USING ERRCODE='P0002';END IF;UPDATE public.product_presentations SET active=p_active,version=version+1,updated_at=now() WHERE id=p_presentation_id RETURNING to_jsonb(product_presentations.*) INTO a;outv:=jsonb_build_object('id',p_presentation_id,'entity','presentation','active',p_active);PERFORM jg_private.catalog_audit('catalog_presentation_active_changed',p_correlation_id,'presentation',p_presentation_id,b,a);PERFORM jg_private.catalog_finish(p_idempotency_key,outv);RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_create_barcode(p_presentation_id uuid,p_code text,p_symbology text,p_idempotency_key uuid,p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r public.presentation_barcodes;outv jsonb;old jsonb;BEGIN
 PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id);old:=jg_private.catalog_begin(p_idempotency_key,'create_barcode',jsonb_build_object('presentation_id',p_presentation_id,'code',btrim(p_code),'symbology',p_symbology));IF old IS NOT NULL THEN RETURN old;END IF;IF NOT jg_private.catalog_barcode_valid(p_code,p_symbology) THEN RAISE EXCEPTION 'Invalid barcode check digit or format' USING ERRCODE='22023';END IF;
 INSERT INTO public.presentation_barcodes(presentation_id,code,symbology,created_by_user)VALUES(p_presentation_id,btrim(p_code),p_symbology,auth.uid())RETURNING * INTO r;outv:=jsonb_build_object('id',r.id,'entity','barcode');PERFORM jg_private.catalog_audit('catalog_barcode_created',p_correlation_id,'barcode',r.id,NULL,to_jsonb(r));PERFORM jg_private.catalog_finish(p_idempotency_key,outv);RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_edit_barcode(p_barcode_id uuid,p_code text,p_symbology text,p_idempotency_key uuid,p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b jsonb;a jsonb;outv jsonb;old jsonb;BEGIN
 PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id);old:=jg_private.catalog_begin(p_idempotency_key,'edit_barcode',jsonb_build_object('id',p_barcode_id,'code',btrim(p_code),'symbology',p_symbology));IF old IS NOT NULL THEN RETURN old;END IF;SELECT to_jsonb(x) INTO b FROM public.presentation_barcodes x WHERE id=p_barcode_id FOR UPDATE;IF b IS NULL THEN RAISE EXCEPTION 'Barcode not found' USING ERRCODE='P0002';END IF;IF NOT jg_private.catalog_barcode_valid(p_code,p_symbology) THEN RAISE EXCEPTION 'Invalid barcode check digit or format' USING ERRCODE='22023';END IF;UPDATE public.presentation_barcodes SET code=btrim(p_code),symbology=p_symbology WHERE id=p_barcode_id RETURNING to_jsonb(presentation_barcodes.*) INTO a;outv:=jsonb_build_object('id',p_barcode_id,'entity','barcode');PERFORM jg_private.catalog_audit('catalog_barcode_updated',p_correlation_id,'barcode',p_barcode_id,b,a);PERFORM jg_private.catalog_finish(p_idempotency_key,outv);RETURN outv;
END; $$;

CREATE OR REPLACE FUNCTION public.jg_admin_set_barcode_active(p_barcode_id uuid,p_active boolean,p_idempotency_key uuid,p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b jsonb;a jsonb;outv jsonb;old jsonb;BEGIN
 PERFORM jg_private.catalog_admin_guard(p_idempotency_key,p_correlation_id);old:=jg_private.catalog_begin(p_idempotency_key,'set_barcode_active',jsonb_build_object('id',p_barcode_id,'active',p_active));IF old IS NOT NULL THEN RETURN old;END IF;SELECT to_jsonb(x) INTO b FROM public.presentation_barcodes x WHERE id=p_barcode_id FOR UPDATE;IF b IS NULL THEN RAISE EXCEPTION 'Barcode not found' USING ERRCODE='P0002';END IF;UPDATE public.presentation_barcodes SET active=p_active WHERE id=p_barcode_id RETURNING to_jsonb(presentation_barcodes.*) INTO a;outv:=jsonb_build_object('id',p_barcode_id,'entity','barcode','active',p_active);PERFORM jg_private.catalog_audit('catalog_barcode_active_changed',p_correlation_id,'barcode',p_barcode_id,b,a);PERFORM jg_private.catalog_finish(p_idempotency_key,outv);RETURN outv;
END; $$;

-- No direct table DML and no anonymous execution. authenticated may invoke the
-- functions, but the first statement in every function is the admin guard.
DO $grants$
DECLARE f text; sig text;
BEGIN
  FOREACH f IN ARRAY ARRAY['jg_admin_create_category','jg_admin_edit_category','jg_admin_set_category_active','jg_admin_create_brand','jg_admin_edit_brand','jg_admin_set_brand_active','jg_admin_create_product','jg_admin_edit_product','jg_admin_set_product_active','jg_admin_create_presentation','jg_admin_edit_presentation','jg_admin_set_presentation_active','jg_admin_create_barcode','jg_admin_edit_barcode','jg_admin_set_barcode_active'] LOOP
    FOR sig IN SELECT oid::regprocedure::text FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname=f LOOP
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', sig);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', sig);
    END LOOP;
  END LOOP;
END
$grants$;

-- SECURITY DEFINER functions must not depend on the role that applies the
-- migration. Keep the owner fixed to the trusted database owner, just like
-- the Module 1 security baseline.
DO $owners$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS signature
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE (n.nspname = 'public' AND p.proname LIKE 'jg_admin_%')
        OR (n.nspname = 'jg_private' AND p.proname LIKE 'catalog_%')
  LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f.signature);
  END LOOP;
END
$owners$;

REVOKE ALL ON FUNCTION jg_private.catalog_admin_guard(uuid,uuid), jg_private.catalog_begin(uuid,text,jsonb), jg_private.catalog_finish(uuid,jsonb), jg_private.catalog_audit(text,uuid,text,uuid,jsonb,jsonb), jg_private.catalog_barcode_valid(text,text) FROM PUBLIC, anon, authenticated, service_role;

-- service_role is deliberately not an administrative catalog client. It must
-- not inherit an execute grant if one was present from an earlier definition.
DO $public_grants$
DECLARE f text; sig text;
BEGIN
  FOREACH f IN ARRAY ARRAY['jg_admin_create_category','jg_admin_edit_category','jg_admin_set_category_active','jg_admin_create_brand','jg_admin_edit_brand','jg_admin_set_brand_active','jg_admin_create_product','jg_admin_edit_product','jg_admin_set_product_active','jg_admin_create_presentation','jg_admin_edit_presentation','jg_admin_set_presentation_active','jg_admin_create_barcode','jg_admin_edit_barcode','jg_admin_set_barcode_active'] LOOP
    FOR sig IN SELECT oid::regprocedure::text FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname=f LOOP
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM service_role', sig);
    END LOOP;
  END LOOP;
END
$public_grants$;
COMMIT;
