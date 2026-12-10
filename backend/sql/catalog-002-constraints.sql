-- DB-CAT-SCHEMA: cross-row presentation invariants.
BEGIN;

CREATE OR REPLACE FUNCTION public.jg_catalog_validate_presentation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  contained_product uuid;
  contained_kind text;
  base_unit text;
BEGIN
  IF NEW.kind = 'unit' THEN
    IF NEW.contained_presentation_id IS NOT NULL OR NEW.contained_quantity IS NOT NULL THEN
      RAISE EXCEPTION 'unit presentation cannot contain another presentation';
    END IF;
    SELECT p.base_unit INTO base_unit
      FROM public.products p
     WHERE p.id = NEW.product_id;
    IF base_unit = 'un' AND NEW.default_content IS DISTINCT FROM 1 THEN
      RAISE EXCEPTION 'unit presentation for base unit un must have content 1';
    END IF;
  ELSE
    SELECT p.product_id, p.kind
      INTO contained_product, contained_kind
      FROM public.product_presentations p
     WHERE p.id = NEW.contained_presentation_id;

    IF contained_product IS NULL
       OR contained_kind <> 'unit'
       OR contained_product <> NEW.product_id THEN
      RAISE EXCEPTION 'pack must contain a unit presentation of the same product';
    END IF;

    IF NEW.contained_quantity IS NULL OR NEW.contained_quantity < 2 THEN
      RAISE EXCEPTION 'pack contained quantity must be at least 2';
    END IF;
  END IF;

  -- A presentation can itself be referenced by existing packs. Revalidate
  -- that reverse relationship when its product or kind changes; otherwise an
  -- update of a unit could silently turn an existing pack into an invalid
  -- pack. The composite FK above covers product changes, while this check
  -- covers the unit/pack discriminator.
  IF EXISTS (
    SELECT 1
      FROM public.product_presentations parent
     WHERE parent.contained_presentation_id = NEW.id
       AND NEW.kind <> 'unit'
  ) THEN
    RAISE EXCEPTION 'pack cannot contain a pack presentation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER product_presentations_validate
AFTER INSERT OR UPDATE OF product_id, kind, contained_presentation_id, contained_quantity
ON public.product_presentations
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION public.jg_catalog_validate_presentation();

REVOKE ALL ON FUNCTION public.jg_catalog_validate_presentation() FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
