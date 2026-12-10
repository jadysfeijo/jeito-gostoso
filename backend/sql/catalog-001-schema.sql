-- DB-CAT-SCHEMA: catalog tables and database-owned invariants.
-- This file is applied after the reviewed identity/audit baseline.
BEGIN;

CREATE EXTENSION IF NOT EXISTS unaccent;

-- unaccent() is stable because its dictionary is configurable. The catalog
-- dictionary is fixed by this migration, so this wrapper is safe for indexes.
CREATE OR REPLACE FUNCTION public.jg_catalog_normalize_name(p_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
RETURNS NULL ON NULL INPUT
SET search_path = public, extensions, pg_catalog
AS $$
  SELECT lower(btrim(unaccent(btrim(p_name))))
$$;

CREATE TABLE public.product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  active boolean NOT NULL DEFAULT true,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  active boolean NOT NULL DEFAULT true,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  category_id uuid REFERENCES public.product_categories(id),
  base_unit text NOT NULL CHECK (base_unit IN ('g', 'ml', 'un')),
  control_mode text NOT NULL CHECK (control_mode IN ('bulk', 'package')),
  storage_type text NOT NULL CHECK (storage_type IN ('dry', 'refrigerated', 'frozen')),
  min_stock bigint CHECK (min_stock IS NULL OR min_stock >= 0),
  active boolean NOT NULL DEFAULT true,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.product_presentations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id),
  brand_id uuid REFERENCES public.brands(id),
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 160),
  kind text NOT NULL CHECK (kind IN ('unit', 'pack')),
  default_content bigint CHECK (default_content IS NULL OR default_content > 0),
  contained_presentation_id uuid,
  contained_quantity integer CHECK (contained_quantity IS NULL OR contained_quantity >= 2),
  conversion_locked_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- The composite key lets the database enforce that a pack's contained
  -- presentation belongs to the same product, including on later changes.
  CONSTRAINT product_presentations_id_product_uq UNIQUE (id, product_id),
  CONSTRAINT product_presentations_contained_same_product_fk
    FOREIGN KEY (contained_presentation_id, product_id)
    REFERENCES public.product_presentations (id, product_id),
  CHECK (
    (kind = 'unit' AND contained_presentation_id IS NULL AND contained_quantity IS NULL)
    OR
    (kind = 'pack' AND default_content IS NULL
      AND contained_presentation_id IS NOT NULL AND contained_quantity IS NOT NULL)
  )
);

CREATE TABLE public.presentation_barcodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  presentation_id uuid NOT NULL REFERENCES public.product_presentations(id),
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  symbology text NOT NULL CHECK (symbology IN ('ean8', 'ean13', 'upca', 'gtin14', 'other')),
  active boolean NOT NULL DEFAULT true,
  created_by_user uuid REFERENCES auth.users(id),
  created_by_employee uuid REFERENCES public.employees(id),
  terminal_id uuid REFERENCES public.terminals(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX product_categories_active_name_uq
  ON public.product_categories (public.jg_catalog_normalize_name(name))
  WHERE active;
CREATE UNIQUE INDEX brands_active_name_uq
  ON public.brands (public.jg_catalog_normalize_name(name))
  WHERE active;
CREATE UNIQUE INDEX products_active_name_uq
  ON public.products (public.jg_catalog_normalize_name(name))
  WHERE active;
CREATE UNIQUE INDEX presentation_barcodes_active_code_uq
  ON public.presentation_barcodes (btrim(code))
  WHERE active;

-- Catalog writes are exclusively through audited jg_* functions added later.
DO $grant$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'product_categories', 'brands', 'products',
    'product_presentations', 'presentation_barcodes'
  ] LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', table_name);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated', table_name);
    -- The service key is not a catalog write API.  Catalog mutations must be
    -- made by the audited SECURITY DEFINER jg_* RPCs added by later catalog
    -- migrations; granting table DML here would provide an unaudited bypass.
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM service_role', table_name);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
  END LOOP;
END
$grant$;

CREATE POLICY product_categories_catalog_read ON public.product_categories
  FOR SELECT TO authenticated
  USING (public.jg_is_admin() OR public.jg_terminal_id() IS NOT NULL);
CREATE POLICY brands_catalog_read ON public.brands
  FOR SELECT TO authenticated
  USING (public.jg_is_admin() OR public.jg_terminal_id() IS NOT NULL);
CREATE POLICY products_catalog_read ON public.products
  FOR SELECT TO authenticated
  USING (public.jg_is_admin() OR public.jg_terminal_id() IS NOT NULL);
CREATE POLICY presentations_catalog_read ON public.product_presentations
  FOR SELECT TO authenticated
  USING (public.jg_is_admin() OR public.jg_terminal_id() IS NOT NULL);
CREATE POLICY barcodes_catalog_read ON public.presentation_barcodes
  FOR SELECT TO authenticated
  USING (public.jg_is_admin() OR public.jg_terminal_id() IS NOT NULL);

REVOKE ALL ON FUNCTION public.jg_catalog_normalize_name(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jg_catalog_normalize_name(text) TO service_role;

COMMIT;
