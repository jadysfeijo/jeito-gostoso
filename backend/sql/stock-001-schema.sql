-- DB-STOCK-SCHEMA-v0-15-0: stock tables and database-owned invariants.
-- Writes are reserved for the transactional jg_stock_* RPCs added later.
BEGIN;

CREATE SEQUENCE public.stock_package_code_seq AS bigint START WITH 1 INCREMENT BY 1 NO CYCLE;

CREATE TABLE public.withdrawal_destinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  active boolean NOT NULL DEFAULT true,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX withdrawal_destinations_active_name_uq
  ON public.withdrawal_destinations (public.jg_catalog_normalize_name(name))
  WHERE active;

CREATE TABLE public.stock_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id),
  location_id uuid NOT NULL REFERENCES public.storage_locations(id),
  expiry_date date,
  quantity bigint NOT NULL CHECK (quantity >= 0),
  received_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stock_lots_product_location_expiry_uq
    UNIQUE NULLS NOT DISTINCT (product_id, location_id, expiry_date)
);

CREATE TABLE public.stock_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL DEFAULT ('JG-' || lpad(nextval('public.stock_package_code_seq')::text, 6, '0')),
  product_id uuid NOT NULL REFERENCES public.products(id),
  presentation_id uuid,
  location_id uuid NOT NULL REFERENCES public.storage_locations(id),
  quantity bigint NOT NULL CHECK (quantity > 0),
  expiry_date date,
  status text NOT NULL DEFAULT 'in_stock'
    CHECK (status IN ('in_stock', 'withdrawn', 'discarded', 'adjusted_out')),
  received_at timestamptz NOT NULL DEFAULT now(),
  received_by_employee uuid NOT NULL REFERENCES public.employees(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stock_packages_code_format CHECK (code ~ '^JG-[0-9]{6}$'),
  CONSTRAINT stock_packages_id_product_uq UNIQUE (id, product_id),
  CONSTRAINT stock_packages_presentation_same_product_fk
    FOREIGN KEY (presentation_id, product_id)
    REFERENCES public.product_presentations (id, product_id)
);

CREATE UNIQUE INDEX stock_packages_code_uq ON public.stock_packages(code);

CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN
    ('receipt', 'withdrawal', 'transfer', 'discard', 'adjust_in', 'adjust_out')),
  operation_id uuid NOT NULL REFERENCES public.operation_requests(id),
  employee_id uuid NOT NULL REFERENCES public.employees(id),
  terminal_id uuid NOT NULL REFERENCES public.terminals(id),
  destination_id uuid REFERENCES public.withdrawal_destinations(id),
  reason text,
  note text,
  correlation_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.stock_movement_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movement_id uuid NOT NULL REFERENCES public.stock_movements(id),
  product_id uuid NOT NULL REFERENCES public.products(id),
  presentation_id uuid,
  lot_id uuid REFERENCES public.stock_lots(id),
  package_id uuid REFERENCES public.stock_packages(id),
  from_location_id uuid REFERENCES public.storage_locations(id),
  to_location_id uuid REFERENCES public.storage_locations(id),
  unit_count bigint CHECK (unit_count IS NULL OR unit_count > 0),
  requested_quantity bigint NOT NULL CHECK (requested_quantity >= 0),
  applied_quantity bigint NOT NULL CHECK (applied_quantity >= 0),
  shortfall_quantity bigint NOT NULL CHECK (shortfall_quantity >= 0),
  purchase_value_cents bigint CHECK (purchase_value_cents IS NULL OR purchase_value_cents >= 0),
  expiry_date date,
  CONSTRAINT stock_movement_items_quantities_balance
    CHECK (requested_quantity = applied_quantity + shortfall_quantity),
  CONSTRAINT stock_movement_items_lot_or_package
    CHECK (NOT (lot_id IS NOT NULL AND package_id IS NOT NULL)),
  CONSTRAINT stock_movement_items_presentation_same_product_fk
    FOREIGN KEY (presentation_id, product_id)
    REFERENCES public.product_presentations (id, product_id)
);

-- These checks depend on products.control_mode and therefore belong in a
-- database trigger rather than in a cross-table CHECK constraint.
CREATE OR REPLACE FUNCTION public.jg_stock_validate_control_mode()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  mode text;
BEGIN
  SELECT control_mode INTO mode FROM public.products WHERE id = NEW.product_id;
  IF mode IS NULL THEN
    RAISE EXCEPTION 'Stock product does not exist';
  END IF;
  IF TG_TABLE_NAME = 'stock_lots' AND mode <> 'bulk' THEN
    RAISE EXCEPTION 'Only bulk products may have stock lots';
  END IF;
  IF TG_TABLE_NAME = 'stock_packages' AND mode <> 'package' THEN
    RAISE EXCEPTION 'Only package products may have stock packages';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER stock_lots_control_mode
  BEFORE INSERT OR UPDATE ON public.stock_lots
  FOR EACH ROW EXECUTE FUNCTION public.jg_stock_validate_control_mode();
CREATE TRIGGER stock_packages_control_mode
  BEFORE INSERT OR UPDATE ON public.stock_packages
  FOR EACH ROW EXECUTE FUNCTION public.jg_stock_validate_control_mode();

CREATE OR REPLACE FUNCTION public.jg_stock_reject_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'Stock movements are immutable';
END;
$$;

CREATE TRIGGER stock_movements_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON public.stock_movements
  FOR EACH STATEMENT EXECUTE FUNCTION public.jg_stock_reject_mutation();
CREATE TRIGGER stock_movement_items_append_only
  BEFORE UPDATE OR DELETE OR TRUNCATE ON public.stock_movement_items
  FOR EACH STATEMENT EXECUTE FUNCTION public.jg_stock_reject_mutation();

-- No table is a client write surface. Future jg_* RPCs own their transaction
-- and execute as SECURITY DEFINER; stock reads likewise go through RPC/API.
DO $grant$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'withdrawal_destinations', 'stock_lots', 'stock_packages',
    'stock_movements', 'stock_movement_items'
  ] LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated, service_role', table_name);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
  END LOOP;
END
$grant$;

REVOKE ALL ON SEQUENCE public.stock_package_code_seq FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.jg_stock_validate_control_mode() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.jg_stock_reject_mutation() FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
