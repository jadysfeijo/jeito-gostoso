-- DB-CAT-LOCATIONS-SCHEMA-v0-15-0: administrative storage locations.
BEGIN;

CREATE TABLE public.storage_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  storage_type text NOT NULL CHECK (storage_type IN ('dry', 'refrigerated', 'frozen')),
  active boolean NOT NULL DEFAULT true,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX storage_locations_active_name_uq
  ON public.storage_locations (public.jg_catalog_normalize_name(name))
  WHERE active;

ALTER TABLE public.terminals
  ADD COLUMN default_location_id uuid REFERENCES public.storage_locations(id);

REVOKE ALL ON TABLE public.storage_locations FROM PUBLIC, anon, service_role;
GRANT SELECT ON TABLE public.storage_locations TO authenticated;
ALTER TABLE public.storage_locations ENABLE ROW LEVEL SECURITY;
CREATE POLICY storage_locations_admin_read ON public.storage_locations
  FOR SELECT TO authenticated USING (public.jg_is_admin());

COMMIT;
