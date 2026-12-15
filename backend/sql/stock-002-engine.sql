-- DB-STOCK-ENGINE-v0-15-0: transactional stock domain functions.
-- Commands are prepared by the terminal flow and effects are only reachable
-- from the service-role confirmation RPC below.
BEGIN;

CREATE OR REPLACE FUNCTION jg_private.stock_quantity(
  p_product_id uuid, p_presentation_id uuid, p_units bigint
) RETURNS bigint LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE p public.products; x public.product_presentations; u bigint;
BEGIN
  IF p_units IS NULL OR p_units <= 0 THEN RAISE EXCEPTION 'Quantity must be positive' USING ERRCODE='PT400'; END IF;
  SELECT * INTO p FROM public.products WHERE id=p_product_id AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Product unavailable' USING ERRCODE='PT400'; END IF;
  SELECT * INTO x FROM public.product_presentations WHERE id=p_presentation_id AND product_id=p_product_id AND active FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.presentation_barcodes b WHERE b.presentation_id=x.id AND b.active) THEN
    RAISE EXCEPTION 'Active presentation barcode required' USING ERRCODE='PT400';
  END IF;
  IF x.kind='unit' THEN u:=x.default_content;
  ELSE SELECT unit.default_content*x.contained_quantity INTO u FROM public.product_presentations unit
    WHERE unit.id=x.contained_presentation_id AND unit.kind='unit' AND unit.active;
  END IF;
  IF u IS NULL OR u <= 0 THEN RAISE EXCEPTION 'Presentation has no fixed content' USING ERRCODE='PT400'; END IF;
  RETURN p_units*u;
END $$;

CREATE OR REPLACE FUNCTION jg_private.stock_item_quantity(
  p_product_id uuid, p_presentation_id uuid, p_item jsonb
) RETURNS bigint LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE n bigint; q bigint;
BEGIN
  n := (p_item->>'unitCount')::bigint;
  q := jg_private.stock_quantity(p_product_id,p_presentation_id,n);
  IF q <= 0 THEN RAISE EXCEPTION 'Quantity overflow' USING ERRCODE='22003'; END IF;
  RETURN q;
EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'Invalid unit count' USING ERRCODE='PT400';
END $$;

CREATE OR REPLACE FUNCTION jg_private.stock_lot_add(
  p_product_id uuid, p_location_id uuid, p_expiry date, p_quantity bigint
) RETURNS uuid LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE r public.stock_lots;
BEGIN
  IF p_quantity <= 0 THEN RETURN NULL; END IF;
  INSERT INTO public.stock_lots(product_id,location_id,expiry_date,quantity)
    VALUES(p_product_id,p_location_id,p_expiry,p_quantity)
    ON CONFLICT (product_id,location_id,expiry_date) DO UPDATE
      SET quantity=public.stock_lots.quantity+EXCLUDED.quantity
    RETURNING * INTO r;
  RETURN r.id;
END $$;

CREATE OR REPLACE FUNCTION jg_private.stock_apply_bulk(
  p_movement_id uuid, p_item jsonb, p_kind text, p_employee_id uuid
) RETURNS bigint LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_product_id uuid; v_presentation_id uuid; from_id uuid; to_id uuid; expiry date; requested bigint; remaining bigint; take bigint; lot public.stock_lots; applied bigint:=0; shortfall bigint;
BEGIN
  v_presentation_id := NULLIF(p_item->>'presentationId','')::uuid;
  IF p_item ? 'productId' THEN
    v_product_id := (p_item->>'productId')::uuid;
  ELSE
    SELECT pp.product_id INTO v_product_id FROM public.product_presentations pp
      WHERE pp.id=v_presentation_id AND pp.active;
  END IF;
  from_id := COALESCE(NULLIF(p_item->>'fromLocationId','')::uuid,NULLIF(p_item->>'locationId','')::uuid); to_id := COALESCE(NULLIF(p_item->>'toLocationId','')::uuid,NULLIF(p_item->>'locationId','')::uuid);
  IF p_kind='transfer' THEN
    requested := (p_item->>'quantity')::bigint;
    IF requested IS NULL OR requested <= 0 THEN RAISE EXCEPTION 'Quantity must be positive' USING ERRCODE='PT400'; END IF;
    IF from_id IS NULL OR to_id IS NULL OR from_id=to_id THEN RAISE EXCEPTION 'Transfer locations must differ' USING ERRCODE='PT409'; END IF;
    PERFORM 1 FROM public.storage_locations WHERE id=from_id AND active;
    IF NOT FOUND THEN RAISE EXCEPTION 'Location unavailable' USING ERRCODE='PT400'; END IF;
  ELSE
    requested := jg_private.stock_item_quantity(v_product_id,v_presentation_id,p_item);
  END IF;
  IF p_kind='transfer' THEN
    PERFORM 1 FROM public.storage_locations WHERE id=to_id AND active;
    IF NOT FOUND THEN RAISE EXCEPTION 'Location unavailable' USING ERRCODE='PT400'; END IF;
  END IF;
  remaining:=requested;
  IF p_kind IN ('receipt','adjust_in') THEN
    expiry:=NULLIF(p_item->>'expiryDate','')::date;
    PERFORM 1 FROM public.storage_locations WHERE id=to_id AND active;
    IF NOT FOUND THEN RAISE EXCEPTION 'Location unavailable' USING ERRCODE='PT400'; END IF;
    PERFORM jg_private.stock_lot_add(v_product_id,to_id,expiry,requested);
    INSERT INTO public.stock_movement_items(movement_id,product_id,presentation_id,lot_id,to_location_id,unit_count,requested_quantity,applied_quantity,shortfall_quantity,purchase_value_cents,expiry_date)
      SELECT p_movement_id,v_product_id,v_presentation_id,l.id,to_id,(p_item->>'unitCount')::bigint,requested,requested,0,NULLIF(p_item->>'purchaseValueCents','')::bigint,expiry FROM public.stock_lots l WHERE l.product_id=v_product_id AND l.location_id=to_id AND l.expiry_date IS NOT DISTINCT FROM expiry;
    RETURN requested;
  END IF;
  IF from_id IS NULL THEN RAISE EXCEPTION 'Source location required' USING ERRCODE='PT400'; END IF;
  FOR lot IN SELECT l.* FROM public.stock_lots l WHERE l.product_id=v_product_id AND l.location_id=from_id AND l.quantity>0 ORDER BY l.expiry_date NULLS LAST, l.received_at, l.id FOR UPDATE LOOP
    EXIT WHEN remaining=0; take:=LEAST(remaining,lot.quantity);
    UPDATE public.stock_lots SET quantity=quantity-take WHERE id=lot.id;
    IF p_kind='transfer' THEN PERFORM jg_private.stock_lot_add(v_product_id,to_id,lot.expiry_date,take); END IF;
    -- Transfers and withdrawals retain the lot-level audit trail.  A stock
    -- correction is one requested item, however, so its movement row must
    -- contain the total applied quantity and shortfall across all lots.
    IF p_kind NOT IN ('discard','adjust_out') THEN
      INSERT INTO public.stock_movement_items(movement_id,product_id,presentation_id,lot_id,from_location_id,to_location_id,unit_count,requested_quantity,applied_quantity,shortfall_quantity,expiry_date)
        VALUES(p_movement_id,v_product_id,v_presentation_id,lot.id,from_id,CASE WHEN p_kind='transfer' THEN to_id ELSE NULL END,NULL,take,take,0,lot.expiry_date);
    END IF;
    remaining:=remaining-take; applied:=applied+take;
  END LOOP;
  shortfall:=requested-applied;
  IF p_kind IN ('discard','adjust_out') THEN
    INSERT INTO public.stock_movement_items(movement_id,product_id,presentation_id,from_location_id,to_location_id,unit_count,requested_quantity,applied_quantity,shortfall_quantity,expiry_date)
      VALUES(p_movement_id,v_product_id,v_presentation_id,from_id,NULL,(p_item->>'unitCount')::bigint,requested,applied,requested-applied,NULL);
  ELSIF shortfall>0 THEN
    INSERT INTO public.stock_movement_items(movement_id,product_id,presentation_id,from_location_id,to_location_id,requested_quantity,applied_quantity,shortfall_quantity,expiry_date)
      VALUES(p_movement_id,v_product_id,v_presentation_id,from_id,CASE WHEN p_kind='transfer' THEN to_id ELSE NULL END,shortfall,0,shortfall,NULL);
  END IF;
  RETURN applied;
END $$;

CREATE OR REPLACE FUNCTION jg_private.stock_package_effect(
  p_movement_id uuid, p_item jsonb, p_kind text
) RETURNS bigint LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_code text:=btrim(p_item->>'packageCode'); pkg public.stock_packages; new_status text; dest uuid; requested bigint; last_movement text;
BEGIN
  SELECT * INTO pkg FROM public.stock_packages WHERE public.stock_packages.code=v_code FOR UPDATE;
  IF NOT FOUND OR pkg.status<>'in_stock' THEN
    SELECT max(m.created_at)::text INTO last_movement FROM public.stock_movement_items mi JOIN public.stock_movements m ON m.id=mi.movement_id WHERE mi.package_id=pkg.id;
    RAISE EXCEPTION 'Package unavailable: % at % last_movement=%',v_code,coalesce(pkg.status,'not_found'),coalesce(last_movement,'never') USING ERRCODE='PT409';
  END IF;
  requested:=pkg.quantity; dest:=NULLIF(p_item->>'toLocationId','')::uuid;
  IF p_kind='transfer' THEN
    IF pkg.location_id=dest THEN RAISE EXCEPTION 'Transfer locations must differ' USING ERRCODE='PT409'; END IF;
    PERFORM 1 FROM public.storage_locations WHERE id=dest AND active;
    IF NOT FOUND THEN RAISE EXCEPTION 'Location unavailable' USING ERRCODE='PT400'; END IF;
    UPDATE public.stock_packages SET location_id=dest WHERE id=pkg.id;
  ELSE
    new_status:=CASE p_kind WHEN 'withdrawal' THEN 'withdrawn' WHEN 'discard' THEN 'discarded' ELSE 'adjusted_out' END;
    UPDATE public.stock_packages SET status=new_status WHERE id=pkg.id;
  END IF;
  INSERT INTO public.stock_movement_items(movement_id,product_id,presentation_id,package_id,from_location_id,to_location_id,requested_quantity,applied_quantity,shortfall_quantity,expiry_date)
    VALUES(p_movement_id,pkg.product_id,pkg.presentation_id,pkg.id,pkg.location_id,CASE WHEN p_kind='transfer' THEN dest ELSE NULL END,requested,requested,0,pkg.expiry_date);
  IF pkg.presentation_id IS NOT NULL THEN
    UPDATE public.product_presentations SET conversion_locked_at=coalesce(conversion_locked_at,clock_timestamp()) WHERE id=pkg.presentation_id;
  END IF;
  RETURN requested;
END $$;

CREATE OR REPLACE FUNCTION jg_private.stock_transfer_command_valid(p_command jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE item jsonb; source_id text; destination_id text;
BEGIN
  IF p_command IS NULL OR jsonb_typeof(p_command) IS DISTINCT FROM 'object'
    OR p_command->>'kind' IS DISTINCT FROM 'stock_transfer'
    OR p_command->>'v' IS DISTINCT FROM '1'
    OR jsonb_typeof(p_command->'items') IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_command->'items') NOT BETWEEN 1 AND 500
    OR (p_command - ARRAY['kind','v','toLocationId','items']::text[]) <> '{}'::jsonb
    OR p_command->>'toLocationId' IS NULL
    OR p_command->>'toLocationId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN false; END IF;
  destination_id := p_command->>'toLocationId';
  FOR item IN SELECT value FROM jsonb_array_elements(p_command->'items') LOOP
    IF jsonb_typeof(item) <> 'object' THEN RETURN false; END IF;
    IF item ? 'packageCode' THEN
      IF (item - ARRAY['packageCode']::text[]) <> '{}'::jsonb OR item->>'packageCode' !~ '^JG-[0-9]{6}$' THEN RETURN false; END IF;
    ELSE
      IF (item ? 'presentationId') = (item ? 'productId')
        OR (item - ARRAY['presentationId','productId','quantity','fromLocationId']::text[]) <> '{}'::jsonb
        OR jsonb_typeof(item->'quantity') <> 'number'
        OR item->>'quantity' !~ '^[1-9][0-9]*$' THEN RETURN false; END IF;
      IF item ? 'presentationId' THEN
        IF item->>'presentationId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN false; END IF;
      ELSE
        IF item->>'productId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN false; END IF;
      END IF;
      source_id := item->>'fromLocationId';
      IF source_id IS NULL OR source_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR lower(source_id)=lower(destination_id) THEN RETURN false; END IF;
    END IF;
  END LOOP;
  RETURN true;
EXCEPTION WHEN others THEN RETURN false;
END $$;

CREATE OR REPLACE FUNCTION jg_private.stock_withdrawal_command_valid(p_command jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE item jsonb;
BEGIN
  IF p_command IS NULL OR jsonb_typeof(p_command) IS DISTINCT FROM 'object' OR p_command->>'kind' IS DISTINCT FROM 'stock_withdrawal'
    OR p_command->>'v' IS DISTINCT FROM '1' OR jsonb_typeof(p_command->'items') IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_command->'items') NOT BETWEEN 1 AND 500
    OR (p_command - ARRAY['kind','v','destinationId','items']::text[]) <> '{}'::jsonb
    OR p_command->>'destinationId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN false; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_command->'items') LOOP
    IF jsonb_typeof(item) <> 'object' THEN RETURN false; END IF;
    IF item ? 'packageCode' THEN
      IF (item - ARRAY['packageCode']::text[]) <> '{}'::jsonb OR item->>'packageCode' !~ '^JG-[0-9]{6}$' THEN RETURN false; END IF;
    ELSIF (item - ARRAY['presentationId','unitCount','locationId']::text[]) <> '{}'::jsonb
      OR NOT (item ?& ARRAY['presentationId','unitCount','locationId']::text[])
      OR item->>'presentationId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR item->>'locationId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR jsonb_typeof(item->'unitCount') <> 'number' OR item->>'unitCount' !~ '^[1-9][0-9]*$' THEN RETURN false; END IF;
  END LOOP;
  RETURN true;
EXCEPTION WHEN others THEN RETURN false;
END $$;

-- Receipt v1 has two deliberately closed item shapes. Keep this check in the
-- database so callers cannot bypass the HTTP preparation validation.
CREATE OR REPLACE FUNCTION jg_private.stock_receipt_command_valid(p_command jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE item jsonb; package_item jsonb;
BEGIN
  IF jsonb_typeof(p_command) <> 'object' OR p_command->>'kind' <> 'stock_receipt'
    OR p_command->>'v' <> '1' OR jsonb_typeof(p_command->'items') <> 'array'
    OR (p_command - ARRAY['kind','v','items']::text[]) <> '{}'::jsonb
    OR jsonb_array_length(p_command->'items') NOT BETWEEN 1 AND 500 THEN RETURN false; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_command->'items') LOOP
    IF jsonb_typeof(item) <> 'object' THEN RETURN false; END IF;
    IF item ? 'packages' THEN
      IF NOT (item ?& ARRAY['productId','packages','locationId']::text[])
        OR (item - ARRAY['productId','presentationId','packages','locationId','purchaseValueCents']::text[]) <> '{}'::jsonb
        OR item->>'productId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        OR item->>'locationId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        OR jsonb_typeof(item->'packages') <> 'array' OR jsonb_array_length(item->'packages') NOT BETWEEN 1 AND 500
        OR (item ? 'presentationId' AND item->>'presentationId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
        OR (item ? 'purchaseValueCents' AND (jsonb_typeof(item->'purchaseValueCents') <> 'number' OR item->>'purchaseValueCents' !~ '^[0-9]+$')) THEN RETURN false; END IF;
      FOR package_item IN SELECT value FROM jsonb_array_elements(item->'packages') LOOP
        IF jsonb_typeof(package_item) <> 'object' OR NOT (package_item ? 'quantity')
          OR (package_item - ARRAY['quantity','expiryDate']::text[]) <> '{}'::jsonb
          OR jsonb_typeof(package_item->'quantity') <> 'number' OR package_item->>'quantity' !~ '^[1-9][0-9]*$'
          OR (package_item ? 'expiryDate' AND (jsonb_typeof(package_item->'expiryDate') <> 'string' OR package_item->>'expiryDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')) THEN RETURN false; END IF;
      END LOOP;
    ELSE
      IF NOT (item ?& ARRAY['presentationId','unitCount','locationId']::text[])
        OR (item - ARRAY['presentationId','unitCount','locationId','expiryDate','purchaseValueCents']::text[]) <> '{}'::jsonb
        OR item->>'presentationId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        OR item->>'locationId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        OR jsonb_typeof(item->'unitCount') <> 'number' OR item->>'unitCount' !~ '^[1-9][0-9]*$'
        OR (item ? 'expiryDate' AND (jsonb_typeof(item->'expiryDate') <> 'string' OR item->>'expiryDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'))
        OR (item ? 'purchaseValueCents' AND (jsonb_typeof(item->'purchaseValueCents') <> 'number' OR item->>'purchaseValueCents' !~ '^[0-9]+$')) THEN RETURN false; END IF;
    END IF;
  END LOOP;
  RETURN true;
EXCEPTION WHEN others THEN RETURN false;
END $$;

-- Corrections are deliberately stricter than the generic stock operation
-- envelope.  Keeping this closed-shape check in the database prevents a
-- caller with a prepared row (or a future HTTP path) from bypassing the PIN
-- protected domain rules.
CREATE OR REPLACE FUNCTION jg_private.stock_correction_command_valid(p_command jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE item jsonb; mode text; reason text;
BEGIN
  IF p_command IS NULL OR jsonb_typeof(p_command) IS DISTINCT FROM 'object'
    OR p_command->>'kind' <> 'stock_correction'
    OR p_command->>'v' <> '1'
    OR jsonb_typeof(p_command->'items') <> 'array'
    OR jsonb_array_length(p_command->'items') NOT BETWEEN 1 AND 500
    OR (p_command - ARRAY['kind','v','mode','reason','note','items']::text[]) <> '{}'::jsonb
    OR p_command->>'mode' IS NULL OR p_command->>'mode' NOT IN ('discard','adjust_in','adjust_out')
    OR jsonb_typeof(p_command->'reason') IS DISTINCT FROM 'string' THEN RETURN false; END IF;

  mode := p_command->>'mode'; reason := btrim(p_command->>'reason');
  IF reason = '' OR length(reason) > 120
    OR (p_command ? 'note' AND (jsonb_typeof(p_command->'note') IS DISTINCT FROM 'string' OR length(p_command->>'note') > 2000))
    OR (mode = 'discard' AND reason NOT IN ('vencido','estragado','avaria','outro')) THEN RETURN false; END IF;

  FOR item IN SELECT value FROM jsonb_array_elements(p_command->'items') LOOP
    IF jsonb_typeof(item) <> 'object' THEN RETURN false; END IF;
    IF item ? 'packageCode' THEN
      -- A PACKAGE has no positive correction: it can only be consumed as a
      -- discard or adjusted_out, and its quantity is the registered one.
      IF mode = 'adjust_in' OR (item - ARRAY['packageCode']::text[]) <> '{}'::jsonb
        OR jsonb_typeof(item->'packageCode') IS DISTINCT FROM 'string'
        OR item->>'packageCode' !~ '^JG-[0-9]{6}$' THEN RETURN false; END IF;
    ELSE
      IF (item - ARRAY['presentationId','unitCount','locationId','expiryDate']::text[]) <> '{}'::jsonb
        OR NOT (item ?& ARRAY['presentationId','unitCount','locationId']::text[])
        OR jsonb_typeof(item->'presentationId') IS DISTINCT FROM 'string'
        OR jsonb_typeof(item->'locationId') IS DISTINCT FROM 'string'
        OR item->>'presentationId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        OR item->>'locationId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        OR jsonb_typeof(item->'unitCount') <> 'number' OR item->>'unitCount' !~ '^[1-9][0-9]*$'
        OR (item ? 'expiryDate' AND (jsonb_typeof(item->'expiryDate') <> 'string' OR item->>'expiryDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')) THEN RETURN false; END IF;
    END IF;
  END LOOP;
  RETURN true;
EXCEPTION WHEN others THEN RETURN false;
END $$;

CREATE OR REPLACE FUNCTION jg_private.stock_execute(
  p_operation_id uuid, p_operation_version bigint, p_command_hash text,
  p_terminal_id uuid, p_session_id uuid, p_employee_id uuid,
  p_credential_version bigint, p_required_role public.jg_employee_role,
  p_correlation_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE o public.operation_requests; c jsonb; item jsonb; package_quantity jsonb; movement_id uuid; kind text; mode text; applied bigint; operation_auth uuid; authorized uuid; product_id uuid; presentation_id uuid; pkg public.stock_packages; package_id uuid; package_code text; package_codes jsonb:='[]'::jsonb; lock_at timestamptz; package_amount bigint;
BEGIN
  SELECT * INTO o FROM public.operation_requests WHERE id=p_operation_id FOR UPDATE;
  IF NOT FOUND OR o.state='cancelled' THEN RAISE SQLSTATE 'PT403' USING MESSAGE='Operation denied'; END IF;
  IF o.state='confirmed' THEN RETURN o.id; END IF;
  IF o.version IS DISTINCT FROM p_operation_version OR o.command_hash IS DISTINCT FROM p_command_hash OR o.terminal_id IS DISTINCT FROM p_terminal_id OR o.session_id IS DISTINCT FROM p_session_id THEN RAISE SQLSTATE 'PT403' USING MESSAGE='Operation denied'; END IF;
  c:=o.command; kind:=o.operation_type; mode:=coalesce(c->>'mode','');
  IF kind NOT IN ('jg_stock_receipt','jg_stock_withdrawal','jg_stock_transfer','jg_stock_correction') OR jsonb_typeof(c->'items')<>'array' OR jsonb_array_length(c->'items')=0 THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid stock command'; END IF;
  IF kind='jg_stock_receipt' AND NOT jg_private.stock_receipt_command_valid(c) THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid stock receipt'; END IF;
  IF kind='jg_stock_withdrawal' AND NOT jg_private.stock_withdrawal_command_valid(c) THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid stock withdrawal'; END IF;
  IF kind='jg_stock_transfer' AND NOT jg_private.stock_transfer_command_valid(c) THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid stock transfer'; END IF;
  IF kind='jg_stock_correction' AND NOT jg_private.stock_correction_command_valid(c) THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid stock correction'; END IF;
  IF c->>'kind' IS DISTINCT FROM replace(kind,'jg_','') THEN RAISE SQLSTATE 'PT403' USING MESSAGE='Operation denied'; END IF;
  IF kind='jg_stock_correction' AND mode NOT IN ('discard','adjust_in','adjust_out') THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid correction'; END IF;
  IF kind='jg_stock_correction' AND p_required_role NOT IN ('stock_manager'::public.jg_employee_role,'administrator'::public.jg_employee_role) THEN RAISE SQLSTATE 'PT403' USING MESSAGE='Operation denied'; END IF;
  IF kind<>'jg_stock_correction' AND p_required_role NOT IN ('operator'::public.jg_employee_role,'stock_manager'::public.jg_employee_role,'administrator'::public.jg_employee_role) THEN RAISE SQLSTATE 'PT403' USING MESSAGE='Operation denied'; END IF;
  PERFORM 1 FROM public.employees e JOIN public.employee_roles r ON r.employee_id=e.id WHERE e.id=p_employee_id AND e.active AND e.credential_version=p_credential_version AND r.role=p_required_role FOR UPDATE;
  IF NOT FOUND THEN RAISE SQLSTATE 'PT403' USING MESSAGE='Operation denied'; END IF;
  PERFORM 1 FROM public.terminals t JOIN jg_private.terminal_sessions s ON s.terminal_id=t.id AND s.auth_user_id=t.auth_user_id WHERE t.id=p_terminal_id AND t.active AND t.revoked_at IS NULL AND s.session_id=p_session_id AND s.revoked_at IS NULL FOR UPDATE OF t,s;
  IF NOT FOUND THEN RAISE SQLSTATE 'PT403' USING MESSAGE='Operation denied'; END IF;
  operation_auth:=public.jg_issue_operation_authorization(p_operation_id,p_employee_id,p_credential_version,p_required_role);
  authorized:=jg_private.consume_operation_authorization(operation_auth,p_operation_id,p_terminal_id,p_session_id,p_command_hash);
  IF authorized IS DISTINCT FROM p_employee_id THEN RAISE SQLSTATE 'PT403' USING MESSAGE='Operation denied'; END IF;
  IF kind='jg_stock_withdrawal' THEN
    PERFORM 1 FROM public.withdrawal_destinations WHERE id=(c->>'destinationId')::uuid AND active FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Withdrawal destination unavailable' USING ERRCODE='PT409'; END IF;
  END IF;
  INSERT INTO public.stock_movements(kind,operation_id,employee_id,terminal_id,destination_id,reason,note,correlation_id)
    VALUES(CASE kind WHEN 'jg_stock_receipt' THEN 'receipt' WHEN 'jg_stock_withdrawal' THEN 'withdrawal' WHEN 'jg_stock_transfer' THEN 'transfer' ELSE mode END,p_operation_id,p_employee_id,p_terminal_id,NULLIF(c->>'destinationId','')::uuid,NULLIF(c->>'reason',''),NULLIF(c->>'note',''),p_correlation_id) RETURNING id INTO movement_id;
  FOR item IN SELECT value FROM jsonb_array_elements(c->'items') LOOP
    -- The transfer destination is command-wide; add it only to the trusted
    -- server-side working copy consumed by the effect functions.
    IF kind='jg_stock_transfer' THEN item := item || jsonb_build_object('toLocationId', c->>'toLocationId'); END IF;
    IF kind='jg_stock_receipt' AND jsonb_typeof(item->'packages')='array' THEN
      product_id:=(item->>'productId')::uuid; presentation_id:=NULLIF(item->>'presentationId','')::uuid;
      PERFORM 1 FROM public.products WHERE id=product_id AND control_mode='package' AND active FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Package product unavailable' USING ERRCODE='PT400'; END IF;
      IF presentation_id IS NOT NULL THEN
        PERFORM 1 FROM public.product_presentations pp WHERE pp.id=presentation_id AND pp.product_id=(item->>'productId')::uuid AND pp.active FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Presentation unavailable' USING ERRCODE='PT400'; END IF;
      END IF;
      PERFORM 1 FROM public.storage_locations WHERE id=COALESCE(NULLIF(item->>'toLocationId','')::uuid,NULLIF(item->>'locationId','')::uuid) AND active;
      IF NOT FOUND THEN RAISE EXCEPTION 'Location unavailable' USING ERRCODE='PT400'; END IF;
      FOR package_quantity IN SELECT value FROM jsonb_array_elements(item->'packages') LOOP
        package_amount:=(package_quantity->>'quantity')::bigint;
        IF package_amount IS NULL OR package_amount<=0 THEN RAISE EXCEPTION 'Package quantity must be positive' USING ERRCODE='PT400'; END IF;
        INSERT INTO public.stock_packages(product_id,presentation_id,location_id,quantity,expiry_date,received_by_employee)
          VALUES(product_id,presentation_id,COALESCE(NULLIF(item->>'toLocationId','')::uuid,NULLIF(item->>'locationId','')::uuid),package_amount,NULLIF(package_quantity->>'expiryDate','')::date,p_employee_id) RETURNING id,code INTO package_id,package_code;
        package_codes:=package_codes || jsonb_build_array(package_code);
        INSERT INTO public.stock_movement_items(movement_id,product_id,presentation_id,package_id,to_location_id,requested_quantity,applied_quantity,shortfall_quantity,purchase_value_cents,expiry_date)
          VALUES(movement_id,product_id,presentation_id,package_id,COALESCE(NULLIF(item->>'toLocationId','')::uuid,NULLIF(item->>'locationId','')::uuid),package_amount,package_amount,0,NULLIF(item->>'purchaseValueCents','')::bigint,NULLIF(package_quantity->>'expiryDate','')::date);
      END LOOP;
      IF presentation_id IS NOT NULL THEN
        UPDATE public.product_presentations SET conversion_locked_at=coalesce(conversion_locked_at,clock_timestamp()) WHERE id=presentation_id;
      END IF;
    ELSIF coalesce(item->>'packageCode','')<>'' THEN
      PERFORM jg_private.stock_package_effect(movement_id,item,CASE kind WHEN 'jg_stock_transfer' THEN 'transfer' WHEN 'jg_stock_withdrawal' THEN 'withdrawal' ELSE mode END);
    ELSE
      IF kind='jg_stock_receipt' THEN
        SELECT pp.product_id INTO product_id FROM public.product_presentations pp
          WHERE pp.id=(item->>'presentationId')::uuid AND pp.active FOR UPDATE;
        presentation_id:=(item->>'presentationId')::uuid;
        IF product_id IS NULL THEN RAISE EXCEPTION 'Presentation unavailable' USING ERRCODE='PT400'; END IF;
      ELSIF kind='jg_stock_withdrawal' THEN
        presentation_id:=NULLIF(item->>'presentationId','')::uuid;
        SELECT pp.product_id INTO product_id FROM public.product_presentations pp
          WHERE pp.id=presentation_id AND pp.active FOR UPDATE;
      ELSE
        product_id:=NULLIF(item->>'productId','')::uuid; presentation_id:=NULLIF(item->>'presentationId','')::uuid;
        IF kind IN ('jg_stock_transfer','jg_stock_correction') AND presentation_id IS NOT NULL THEN
          SELECT pp.product_id INTO product_id FROM public.product_presentations pp
            WHERE pp.id=presentation_id AND pp.active FOR UPDATE;
        END IF;
      END IF;
      PERFORM 1 FROM public.products WHERE id=product_id AND active
        AND (kind NOT IN ('jg_stock_withdrawal','jg_stock_transfer','jg_stock_correction') OR control_mode='bulk') FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Product unavailable' USING ERRCODE='PT400'; END IF;
      IF kind='jg_stock_receipt' OR mode='adjust_in' THEN
        PERFORM jg_private.stock_apply_bulk(movement_id,item,CASE WHEN kind='jg_stock_receipt' THEN 'receipt' ELSE 'adjust_in' END,p_employee_id);
      ELSE
        PERFORM jg_private.stock_apply_bulk(movement_id,item,CASE
          WHEN kind='jg_stock_transfer' THEN 'transfer'
          WHEN kind='jg_stock_correction' THEN mode
          ELSE 'withdrawal'
        END,p_employee_id);
      END IF;
      SELECT conversion_locked_at INTO lock_at FROM public.product_presentations WHERE id=presentation_id FOR UPDATE;
      IF lock_at IS NULL THEN UPDATE public.product_presentations SET conversion_locked_at=clock_timestamp() WHERE id=presentation_id; END IF;
    END IF;
  END LOOP;
  PERFORM jg_private.write_audit('stock_movement_committed',p_correlation_id,p_employee_id,NULL,p_terminal_id,p_session_id,p_operation_id,jsonb_build_object('movement_id',movement_id,'kind',kind));
  UPDATE public.operation_requests SET state='confirmed',confirmed_at=clock_timestamp(),result=jsonb_build_object('kind',kind,'movementId',movement_id,'authorizationId',operation_auth) || CASE WHEN jsonb_array_length(package_codes)>0 THEN jsonb_build_object('packageCodes',package_codes) ELSE '{}'::jsonb END WHERE id=p_operation_id AND state='prepared';
  RETURN p_operation_id;
END $$;

-- Named domain entry points are kept private; the confirmation dispatcher is
-- the only public callable surface and remains service-role-only.
CREATE OR REPLACE FUNCTION jg_private.stock_receipt(p_operation_id uuid,p_operation_version bigint,p_command_hash text,p_terminal_id uuid,p_session_id uuid,p_employee_id uuid,p_credential_version bigint,p_correlation_id uuid) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT jg_private.stock_execute($1,$2,$3,$4,$5,$6,$7,'operator',$8) $$;
CREATE OR REPLACE FUNCTION jg_private.stock_withdrawal(p_operation_id uuid,p_operation_version bigint,p_command_hash text,p_terminal_id uuid,p_session_id uuid,p_employee_id uuid,p_credential_version bigint,p_correlation_id uuid) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT jg_private.stock_execute($1,$2,$3,$4,$5,$6,$7,'operator',$8) $$;
CREATE OR REPLACE FUNCTION jg_private.stock_transfer(p_operation_id uuid,p_operation_version bigint,p_command_hash text,p_terminal_id uuid,p_session_id uuid,p_employee_id uuid,p_credential_version bigint,p_correlation_id uuid) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT jg_private.stock_execute($1,$2,$3,$4,$5,$6,$7,'operator',$8) $$;
CREATE OR REPLACE FUNCTION jg_private.stock_discard(p_operation_id uuid,p_operation_version bigint,p_command_hash text,p_terminal_id uuid,p_session_id uuid,p_employee_id uuid,p_credential_version bigint,p_correlation_id uuid) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT jg_private.stock_execute($1,$2,$3,$4,$5,$6,$7,'stock_manager',$8) $$;
CREATE OR REPLACE FUNCTION jg_private.stock_adjust_positive(p_operation_id uuid,p_operation_version bigint,p_command_hash text,p_terminal_id uuid,p_session_id uuid,p_employee_id uuid,p_credential_version bigint,p_correlation_id uuid) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT jg_private.stock_execute($1,$2,$3,$4,$5,$6,$7,'stock_manager',$8) $$;
CREATE OR REPLACE FUNCTION jg_private.stock_adjust_negative(p_operation_id uuid,p_operation_version bigint,p_command_hash text,p_terminal_id uuid,p_session_id uuid,p_employee_id uuid,p_credential_version bigint,p_correlation_id uuid) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT jg_private.stock_execute($1,$2,$3,$4,$5,$6,$7,'stock_manager',$8) $$;

CREATE OR REPLACE FUNCTION public.jg_execute_stock_operation(
 p_operation_id uuid,p_operation_version bigint,p_command_hash text,p_terminal_id uuid,p_session_id uuid,p_employee_id uuid,p_credential_version bigint,p_required_role public.jg_employee_role,p_correlation_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_required_role NOT IN ('operator'::public.jg_employee_role,'stock_manager'::public.jg_employee_role,'administrator'::public.jg_employee_role) THEN RAISE SQLSTATE 'PT403' USING MESSAGE='Operation denied'; END IF;
 RETURN jg_private.stock_execute($1,$2,$3,$4,$5,$6,$7,$8,$9);
END $$;
ALTER FUNCTION public.jg_execute_stock_operation(uuid,bigint,text,uuid,uuid,uuid,bigint,public.jg_employee_role,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.jg_execute_stock_operation(uuid,bigint,text,uuid,uuid,uuid,bigint,public.jg_employee_role,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jg_execute_stock_operation(uuid,bigint,text,uuid,uuid,uuid,bigint,public.jg_employee_role,uuid) TO service_role;
REVOKE ALL ON FUNCTION jg_private.stock_execute(uuid,bigint,text,uuid,uuid,uuid,bigint,public.jg_employee_role,uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION jg_private.stock_quantity(uuid,uuid,bigint), jg_private.stock_item_quantity(uuid,uuid,jsonb), jg_private.stock_lot_add(uuid,uuid,date,bigint), jg_private.stock_apply_bulk(uuid,jsonb,text,uuid), jg_private.stock_package_effect(uuid,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION jg_private.stock_receipt_command_valid(jsonb), jg_private.stock_withdrawal_command_valid(jsonb), jg_private.stock_transfer_command_valid(jsonb), jg_private.stock_correction_command_valid(jsonb) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION jg_private.stock_receipt(uuid,bigint,text,uuid,uuid,uuid,bigint,uuid), jg_private.stock_withdrawal(uuid,bigint,text,uuid,uuid,uuid,bigint,uuid), jg_private.stock_transfer(uuid,bigint,text,uuid,uuid,uuid,bigint,uuid), jg_private.stock_discard(uuid,bigint,text,uuid,uuid,uuid,bigint,uuid), jg_private.stock_adjust_positive(uuid,bigint,text,uuid,uuid,uuid,bigint,uuid), jg_private.stock_adjust_negative(uuid,bigint,text,uuid,uuid,uuid,bigint,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.jg_prepare_operation(
 p_operation_type text, p_idempotency_key uuid, p_command jsonb, p_correlation_id uuid)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE tid uuid:=public.jg_terminal_id(); sid uuid; new_id uuid; existing public.operation_requests; command_hash text;
BEGIN
 IF tid IS NULL THEN RAISE SQLSTATE 'PT401' USING MESSAGE='Terminal session required'; END IF;
 sid:=(auth.jwt()->>'session_id')::uuid;
 IF p_idempotency_key IS NULL OR p_correlation_id IS NULL OR p_operation_type NOT IN ('jg_reference_check','jg_catalog_link_barcode','jg_stock_receipt','jg_stock_withdrawal','jg_stock_transfer','jg_stock_correction') THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid operation'; END IF;
 IF p_operation_type='jg_reference_check' AND p_command IS DISTINCT FROM '{"kind":"reference_check","v":1}'::jsonb THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid operation'; END IF;
 IF p_operation_type='jg_catalog_link_barcode' AND (p_command IS NULL OR p_command->>'kind' IS DISTINCT FROM 'catalog_link_barcode' OR p_command->>'v' IS DISTINCT FROM '1' OR jsonb_typeof(p_command) <> 'object' OR NOT (p_command ?& ARRAY['kind','v','code','symbology','presentationId']::text[]) OR (p_command-ARRAY['kind','v','code','symbology','presentationId']::text[])<>'{}'::jsonb) THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid operation'; END IF;
 IF p_operation_type LIKE 'jg_stock_%' AND (p_command IS NULL OR jsonb_typeof(p_command) <> 'object' OR p_command->>'v' IS DISTINCT FROM '1' OR p_command->>'kind' IS NULL OR jsonb_typeof(p_command->'items') <> 'array' OR jsonb_array_length(p_command->'items')<1 OR jsonb_array_length(p_command->'items')>500) THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid stock operation'; END IF;
 IF p_operation_type LIKE 'jg_stock_%' AND p_command->>'kind' IS DISTINCT FROM replace(p_operation_type,'jg_','') THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid stock operation'; END IF;
 IF p_operation_type='jg_stock_receipt' AND NOT jg_private.stock_receipt_command_valid(p_command) THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid stock receipt'; END IF;
 IF p_operation_type='jg_stock_withdrawal' AND NOT jg_private.stock_withdrawal_command_valid(p_command) THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid stock withdrawal'; END IF;
 IF p_operation_type='jg_stock_transfer' AND NOT jg_private.stock_transfer_command_valid(p_command) THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid stock transfer'; END IF;
 IF p_operation_type='jg_stock_correction' AND coalesce(p_command->>'mode','') NOT IN ('discard','adjust_in','adjust_out') THEN RAISE SQLSTATE 'PT400' USING MESSAGE='Invalid correction'; END IF;
 command_hash:=jg_private.command_hash(p_operation_type,p_command);
 INSERT INTO public.operation_requests(terminal_id,session_id,operation_type,idempotency_key,command,command_hash,state) VALUES(tid,sid,p_operation_type,p_idempotency_key,p_command,command_hash,'prepared') ON CONFLICT(terminal_id,idempotency_key) DO NOTHING RETURNING id INTO new_id;
 IF new_id IS NULL THEN SELECT * INTO existing FROM public.operation_requests WHERE terminal_id=tid AND idempotency_key=p_idempotency_key; IF NOT FOUND OR existing.session_id IS DISTINCT FROM sid OR existing.operation_type IS DISTINCT FROM p_operation_type OR existing.command IS DISTINCT FROM p_command OR existing.command_hash IS DISTINCT FROM command_hash THEN RAISE SQLSTATE 'PT409' USING MESSAGE='Idempotency key already used'; END IF; RETURN existing.id; END IF;
 PERFORM jg_private.write_audit('operation_prepared',p_correlation_id,NULL,NULL,tid,sid,new_id,jsonb_build_object('operation_type',p_operation_type,'command_hash',command_hash)); RETURN new_id;
END $$;
REVOKE ALL ON FUNCTION public.jg_prepare_operation(text,uuid,jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.jg_prepare_operation(text,uuid,jsonb,uuid) TO authenticated;
COMMIT;
