-- DB-STOCK-READS-v0-15-0: terminal-only stock read models.
-- These functions intentionally expose operational stock data only. Audit
-- tables and movement details remain outside the terminal read contract.
BEGIN;

CREATE OR REPLACE FUNCTION public.jg_terminal_stock_guard()
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE sid uuid; terminal_id uuid;
BEGIN
  IF auth.uid() IS NULL
     OR (auth.jwt() ->> 'role') IS DISTINCT FROM 'authenticated'
     OR (auth.jwt() ->> 'is_anonymous') IS DISTINCT FROM 'true'
     OR (auth.jwt() ->> 'session_id') IS NULL
     OR (auth.jwt() ->> 'session_id') !~* '^[0-9a-f-]{36}$' THEN
    RAISE SQLSTATE 'PT401' USING MESSAGE = 'Invalid device session';
  END IF;
  sid := (auth.jwt() ->> 'session_id')::uuid;
  SELECT t.id INTO terminal_id
    FROM public.terminals t
    JOIN jg_private.terminal_sessions s ON s.terminal_id = t.id AND s.auth_user_id = t.auth_user_id
    JOIN auth.sessions a ON a.id = s.session_id AND a.user_id = s.auth_user_id
    WHERE t.auth_user_id = auth.uid() AND s.session_id = sid AND s.revoked_at IS NULL
      AND (a.not_after IS NULL OR a.not_after > statement_timestamp());
  IF terminal_id IS NULL THEN
    RAISE SQLSTATE 'PT401' USING MESSAGE = 'Invalid device session';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.terminals t WHERE t.id = terminal_id AND t.active AND t.revoked_at IS NULL) THEN
    RAISE SQLSTATE 'PT403' USING MESSAGE = 'Terminal is not active';
  END IF;
  RETURN terminal_id;
END;
$$;

DROP FUNCTION IF EXISTS public.jg_terminal_stock_product(uuid);

CREATE OR REPLACE FUNCTION public.jg_terminal_stock_product(p_product_id text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE ignored_terminal uuid; result jsonb; p public.products; v_product_id uuid;
BEGIN
  ignored_terminal := public.jg_terminal_stock_guard();
  IF btrim(p_product_id) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE SQLSTATE 'PT400' USING MESSAGE = 'Invalid product id';
  END IF;
  v_product_id := btrim(p_product_id)::uuid;
  SELECT * INTO p FROM public.products WHERE public.products.id = v_product_id AND active;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT jsonb_build_object(
    'product', jsonb_build_object('id', p.id, 'name', p.name, 'baseUnit', p.base_unit, 'controlMode', p.control_mode, 'storageType', p.storage_type),
    'totalQuantity', coalesce((SELECT sum(l.quantity) FROM public.stock_lots l WHERE l.product_id=p.id AND l.quantity>0), 0)
      + coalesce((SELECT sum(sp.quantity) FROM public.stock_packages sp WHERE sp.product_id=p.id AND sp.status='in_stock'), 0),
    'locations', coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'quantity', x.quantity) ORDER BY lower(x.name), x.id)
      FROM (SELECT l.id, l.name, sum(sl.quantity)::bigint quantity FROM public.stock_lots sl
        JOIN public.storage_locations l ON l.id=sl.location_id WHERE sl.product_id=p.id AND sl.quantity>0 AND l.active
        GROUP BY l.id,l.name
        UNION ALL
        SELECT l.id, l.name, sum(sp.quantity)::bigint FROM public.stock_packages sp
        JOIN public.storage_locations l ON l.id=sp.location_id WHERE sp.product_id=p.id AND sp.status='in_stock' AND l.active
        GROUP BY l.id,l.name) x), '[]'::jsonb),
    'lots', CASE WHEN p.control_mode='bulk' THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id', l.id, 'locationId', l.location_id, 'expiryDate', l.expiry_date, 'quantity', l.quantity) ORDER BY l.expiry_date NULLS LAST, l.received_at, l.id)
      FROM public.stock_lots l WHERE l.product_id=p.id AND l.quantity>0), '[]'::jsonb) ELSE '[]'::jsonb END,
    'packages', CASE WHEN p.control_mode='package' THEN coalesce((SELECT jsonb_agg(jsonb_build_object('code', sp.code, 'status', sp.status, 'locationId', sp.location_id, 'quantity', sp.quantity, 'expiryDate', sp.expiry_date) ORDER BY sp.code)
      FROM public.stock_packages sp WHERE sp.product_id=p.id AND sp.status='in_stock'), '[]'::jsonb) ELSE '[]'::jsonb END
  ) INTO result;
  RETURN result;
END;
$$;

DROP FUNCTION IF EXISTS public.jg_terminal_stock_locations(uuid, text);

CREATE OR REPLACE FUNCTION public.jg_terminal_stock_locations(p_location_id text, p_search text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE ignored_terminal uuid; v_location_id uuid;
BEGIN
  ignored_terminal := public.jg_terminal_stock_guard();
  IF btrim(p_location_id) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE SQLSTATE 'PT400' USING MESSAGE = 'Invalid location id';
  END IF;
  IF length(coalesce(p_search, '')) > 160 THEN
    RAISE SQLSTATE 'PT400' USING MESSAGE = 'Invalid stock search';
  END IF;
  v_location_id := btrim(p_location_id)::uuid;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
    'location', jsonb_build_object('id', x.location_id, 'name', x.location_name),
    'items', x.items
  ) ORDER BY lower(x.location_name), x.location_id)
  FROM (
    SELECT l.id location_id, l.name location_name,
      coalesce(jsonb_agg(jsonb_build_object('productId', p.id, 'productName', p.name, 'baseUnit', p.base_unit, 'controlMode', p.control_mode, 'quantity', q.quantity) ORDER BY lower(p.name), p.id) FILTER (WHERE p.id IS NOT NULL), '[]'::jsonb) items
    FROM public.storage_locations l
    LEFT JOIN (SELECT location_id, product_id, sum(quantity)::bigint quantity FROM (
      SELECT location_id, product_id, quantity FROM public.stock_lots WHERE quantity>0
      UNION ALL
      SELECT location_id, product_id, quantity FROM public.stock_packages WHERE status='in_stock'
    ) balances GROUP BY location_id, product_id) q ON q.location_id=l.id
    LEFT JOIN public.products p ON p.id=q.product_id AND p.active
      AND strpos(lower(p.name), lower(coalesce(nullif(btrim(p_search), ''), ''))) > 0
    WHERE l.id=v_location_id AND l.active
    GROUP BY l.id,l.name
  ) x), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.jg_terminal_stock_package(p_code text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE ignored_terminal uuid; result jsonb;
BEGIN
  ignored_terminal := public.jg_terminal_stock_guard();
  IF btrim(p_code) !~ '^JG-[0-9]{6}$' THEN
    RAISE SQLSTATE 'PT400' USING MESSAGE = 'Invalid package code';
  END IF;
  SELECT jsonb_build_object(
    'code', sp.code, 'status', sp.status, 'location', jsonb_build_object('id', l.id, 'name', l.name),
    'quantity', sp.quantity, 'expiryDate', sp.expiry_date,
    'lastMovementAt', (SELECT max(m.created_at) FROM public.stock_movement_items mi JOIN public.stock_movements m ON m.id=mi.movement_id WHERE mi.package_id=sp.id),
    'product', jsonb_build_object('id', p.id, 'name', p.name, 'baseUnit', p.base_unit)
  ) INTO result
  FROM public.stock_packages sp JOIN public.products p ON p.id=sp.product_id
  JOIN public.storage_locations l ON l.id=sp.location_id
  WHERE sp.code=btrim(p_code);
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.jg_terminal_stock_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.jg_terminal_stock_product(text), public.jg_terminal_stock_locations(text,text), public.jg_terminal_stock_package(text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.jg_terminal_stock_product(text), public.jg_terminal_stock_locations(text,text), public.jg_terminal_stock_package(text) TO authenticated;

COMMIT;
