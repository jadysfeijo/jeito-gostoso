-- Apply after the Module 1 baseline.
CREATE OR REPLACE FUNCTION public.jg_prepare_operation(
 p_operation_type text, p_idempotency_key uuid, p_command jsonb, p_correlation_id uuid)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 tid uuid := public.jg_terminal_id();
 sid uuid;
 new_id uuid;
 existing public.operation_requests;
 reference_type CONSTANT text := 'jg_reference_check';
 reference_command CONSTANT jsonb := '{"kind":"reference_check","v":1}';
 catalog_type CONSTANT text := 'jg_catalog_link_barcode';
 stock_types CONSTANT text[] := ARRAY[
  'jg_stock_receipt', 'jg_stock_withdrawal', 'jg_stock_transfer', 'jg_stock_correction'
 ];
 command_hash text;
BEGIN
 IF tid IS NULL THEN
  RAISE SQLSTATE 'PT401' USING MESSAGE = 'Terminal session required';
 END IF;
 sid := (auth.jwt() ->> 'session_id')::uuid;
 IF (p_operation_type IS DISTINCT FROM reference_type AND p_operation_type IS DISTINCT FROM catalog_type
     AND p_operation_type <> ALL(stock_types))
  OR (p_operation_type = reference_type AND p_command IS DISTINCT FROM reference_command)
  OR (p_operation_type = catalog_type AND (
    p_command IS NULL OR jsonb_typeof(p_command) <> 'object' OR coalesce(p_command->>'kind', '') <> 'catalog_link_barcode'
    OR coalesce(p_command->>'v', '') <> '1'
    -- PostgreSQL has no jsonb_object_length(). Check both the required key
    -- set and the absence of any other key instead, so the command remains a
    -- closed, five-field contract.
    OR NOT (p_command ?& ARRAY['kind', 'v', 'code', 'symbology', 'presentationId']::text[])
    OR (p_command - ARRAY['kind', 'v', 'code', 'symbology', 'presentationId']::text[]) <> '{}'::jsonb
    OR nullif(btrim(p_command->>'code'), '') IS NULL OR length(btrim(p_command->>'code')) > 200
    OR coalesce(p_command->>'symbology', '') NOT IN ('ean8','ean13','upca','gtin14','other')
    OR coalesce(p_command->>'presentationId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'))
  OR (p_operation_type = ANY(stock_types) AND (
    p_command IS NULL OR jsonb_typeof(p_command) <> 'object'
    OR p_command->>'v' IS DISTINCT FROM '1'
    OR p_command->>'kind' IS DISTINCT FROM replace(p_operation_type, 'jg_', '')
    OR jsonb_typeof(p_command->'items') <> 'array'
    OR jsonb_array_length(p_command->'items') < 1
    OR jsonb_array_length(p_command->'items') > 500
    OR (p_operation_type = 'jg_stock_correction'
      AND coalesce(p_command->>'mode', '') NOT IN ('discard', 'adjust_in', 'adjust_out'))
    OR (p_operation_type = 'jg_stock_receipt' AND NOT jg_private.stock_receipt_command_valid(p_command))))
  OR p_idempotency_key IS NULL OR p_correlation_id IS NULL THEN
  RAISE SQLSTATE 'PT400' USING MESSAGE = 'Invalid reference operation';
 END IF;

 command_hash := jg_private.command_hash(p_operation_type, p_command);
 INSERT INTO public.operation_requests
  (terminal_id, session_id, operation_type, idempotency_key, command, command_hash, state)
 VALUES
  (tid, sid, p_operation_type, p_idempotency_key, p_command, command_hash, 'prepared')
 ON CONFLICT (terminal_id, idempotency_key) DO NOTHING
 RETURNING id INTO new_id;

 IF new_id IS NULL THEN
  -- A separate statement sees the winner after the unique-index wait at READ COMMITTED.
  SELECT * INTO existing FROM public.operation_requests
   WHERE terminal_id = tid AND idempotency_key = p_idempotency_key;
  IF NOT FOUND OR existing.session_id IS DISTINCT FROM sid
   OR existing.operation_type IS DISTINCT FROM p_operation_type
   OR existing.command IS DISTINCT FROM p_command
   OR existing.command_hash IS DISTINCT FROM command_hash THEN
   RAISE SQLSTATE 'PT409' USING MESSAGE = 'Idempotency key already used';
  END IF;
  RETURN existing.id;
 END IF;

 PERFORM jg_private.write_audit('operation_prepared', p_correlation_id, NULL, NULL,
  tid, sid, new_id, jsonb_build_object('operation_type', p_operation_type, 'command_hash', command_hash));
 RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_prepare_operation(text,uuid,jsonb,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.jg_prepare_operation(text,uuid,jsonb,uuid) TO authenticated;

-- Link a new code only after the PIN flow has selected an eligible employee.
-- The operation row is locked before the presentation and active-code checks;
-- the partial unique index is the final race-safe guard for a competing link.
CREATE OR REPLACE FUNCTION public.jg_execute_catalog_link_barcode(
 p_operation_id uuid, p_operation_version bigint, p_command_hash text,
 p_terminal_id uuid, p_session_id uuid, p_employee_id uuid,
 p_credential_version bigint, p_required_role public.jg_employee_role,
 p_correlation_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE o public.operation_requests; a uuid; e uuid; c jsonb; v_presentation uuid; v_code text; v_symbology text;
BEGIN
 IF p_correlation_id IS NULL OR p_required_role NOT IN ('stock_manager'::public.jg_employee_role, 'administrator'::public.jg_employee_role) THEN
  RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied';
 END IF;
 SELECT * INTO o FROM public.operation_requests WHERE id = p_operation_id FOR UPDATE;
 IF NOT FOUND OR o.state <> 'prepared' OR o.operation_type <> 'jg_catalog_link_barcode'
  OR o.command_hash <> jg_private.command_hash(o.operation_type, o.command)
  OR o.version IS DISTINCT FROM p_operation_version OR o.command_hash IS DISTINCT FROM p_command_hash
  OR o.terminal_id IS DISTINCT FROM p_terminal_id OR o.session_id IS DISTINCT FROM p_session_id
  OR o.command->>'kind' <> 'catalog_link_barcode' OR o.command->>'v' <> '1'
  OR NOT (o.command ?& ARRAY['kind', 'v', 'code', 'symbology', 'presentationId']::text[])
  OR (o.command - ARRAY['kind', 'v', 'code', 'symbology', 'presentationId']::text[]) <> '{}'::jsonb THEN
  RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied';
 END IF;
 c := o.command; v_code := btrim(c->>'code'); v_symbology := c->>'symbology';
 BEGIN v_presentation := (c->>'presentationId')::uuid; EXCEPTION WHEN invalid_text_representation THEN RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied'; END;
 IF v_code IS NULL OR v_code = '' OR length(v_code) > 200 OR v_symbology NOT IN ('ean8','ean13','upca','gtin14','other')
  OR NOT jg_private.catalog_barcode_valid(v_code, v_symbology) THEN
  RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied';
 END IF;
 PERFORM 1 FROM public.employees WHERE id = p_employee_id AND active AND credential_version = p_credential_version FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM jg_private.employee_credentials c0 WHERE c0.employee_id = p_employee_id AND c0.credential_version = p_credential_version AND c0.pepper_version = 1)
  OR NOT EXISTS (SELECT 1 FROM public.employee_roles r WHERE r.employee_id = p_employee_id AND r.role = p_required_role) THEN
  RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied';
 END IF;
 PERFORM 1 FROM public.terminals t JOIN jg_private.terminal_sessions s ON s.terminal_id=t.id AND s.auth_user_id=t.auth_user_id
  WHERE t.id=p_terminal_id AND t.active AND t.revoked_at IS NULL AND s.session_id=p_session_id AND s.revoked_at IS NULL FOR UPDATE OF t,s;
 IF NOT FOUND THEN RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied'; END IF;
 PERFORM 1 FROM public.product_presentations WHERE id = v_presentation AND active FOR UPDATE;
 IF NOT FOUND THEN
  RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied';
 END IF;
 -- A partial unique index is the final correctness guard, but serializing on
 -- the normalized code means a losing confirmation observes the committed
 -- link before it can issue or consume an authorization.
 -- Locals are v_-prefixed: an unqualified `code` collides with presentation_barcodes.code
 -- (PL/pgSQL raises "column reference is ambiguous").
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_code));
 IF EXISTS (SELECT 1 FROM public.presentation_barcodes pb WHERE btrim(pb.code) = v_code AND pb.active) THEN
  RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied';
 END IF;
 a := public.jg_issue_operation_authorization(p_operation_id, p_employee_id, p_credential_version, p_required_role);
 e := jg_private.consume_and_audit_command(a, p_operation_id, p_terminal_id, p_session_id, p_command_hash,
   p_employee_id, p_operation_version, p_credential_version, p_required_role, p_correlation_id);
 IF e IS DISTINCT FROM p_employee_id THEN
  RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied';
 END IF;
 BEGIN
  INSERT INTO public.presentation_barcodes(presentation_id, code, symbology, created_by_employee, terminal_id)
    VALUES (v_presentation, v_code, v_symbology, p_employee_id, p_terminal_id);
 EXCEPTION WHEN unique_violation THEN RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied';
 END;
 INSERT INTO public.audit_events(employee_id, terminal_id, session_id, operation_id, event_type, correlation_id, details)
   VALUES (p_employee_id, p_terminal_id, p_session_id, p_operation_id, 'catalog_barcode_linked', p_correlation_id,
     jsonb_build_object('presentation_id', v_presentation, 'code', v_code, 'symbology', v_symbology));
 UPDATE public.operation_requests SET state='confirmed', confirmed_at=clock_timestamp(),
   result=jsonb_build_object('kind','catalog_link_barcode','presentationId',v_presentation,'code',v_code,'symbology',v_symbology,'confirmed_by',p_employee_id,'authorization_id',a)
   WHERE id=p_operation_id AND state='prepared';
 IF NOT FOUND THEN RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied'; END IF;
 RETURN p_operation_id;
END $$;
ALTER FUNCTION public.jg_execute_catalog_link_barcode(
 uuid,bigint,text,uuid,uuid,uuid,bigint,public.jg_employee_role,uuid
) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.jg_execute_catalog_link_barcode(uuid,bigint,text,uuid,uuid,uuid,bigint,public.jg_employee_role,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jg_execute_catalog_link_barcode(uuid,bigint,text,uuid,uuid,uuid,bigint,public.jg_employee_role,uuid) TO service_role;

-- Replace the baseline RPC in place, retaining its service-role-only grant.
CREATE OR REPLACE FUNCTION public.jg_execute_reference_check(
 p_operation_id uuid, p_operation_version bigint, p_command_hash text,
 p_terminal_id uuid, p_session_id uuid, p_employee_id uuid,
 p_credential_version bigint, p_required_role public.jg_employee_role,
 p_correlation_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE o public.operation_requests; a uuid; e uuid;
BEGIN
 IF p_correlation_id IS NULL OR p_required_role IS DISTINCT FROM 'operator'::public.jg_employee_role THEN
  RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied';
 END IF;
 -- Serialize competing confirmations and recheck the prepared snapshot.
 SELECT * INTO o FROM public.operation_requests WHERE id = p_operation_id FOR UPDATE;
 IF NOT FOUND OR o.state <> 'prepared' OR o.operation_type <> 'jg_reference_check'
  OR o.command <> '{"kind":"reference_check","v":1}'::jsonb
  OR o.command_hash <> jg_private.command_hash(o.operation_type, o.command)
  OR o.version IS DISTINCT FROM p_operation_version OR o.command_hash IS DISTINCT FROM p_command_hash
  OR o.terminal_id IS DISTINCT FROM p_terminal_id OR o.session_id IS DISTINCT FROM p_session_id THEN
  RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied';
 END IF;
 -- Lock the current authorization inputs before issuing and consuming the authorization.
 PERFORM 1 FROM public.employees
 WHERE id = p_employee_id AND active AND credential_version = p_credential_version
 FOR UPDATE;
 IF NOT FOUND THEN RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied'; END IF;

 PERFORM 1 FROM jg_private.employee_credentials c
 JOIN public.employee_roles r ON r.employee_id = c.employee_id
 WHERE c.employee_id = p_employee_id AND c.credential_version = p_credential_version
  AND c.pepper_version = 1 AND r.role = p_required_role
 FOR UPDATE OF c, r;
 IF NOT FOUND THEN RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied'; END IF;

 PERFORM 1 FROM public.terminals t
 JOIN jg_private.terminal_sessions s ON s.terminal_id = t.id AND s.auth_user_id = t.auth_user_id
 WHERE t.id = p_terminal_id AND t.active AND t.revoked_at IS NULL
  AND s.session_id = p_session_id AND s.revoked_at IS NULL
 FOR UPDATE OF t, s;
 IF NOT FOUND THEN RAISE SQLSTATE 'PT403' USING MESSAGE = 'Operation denied'; END IF;

 -- Issue and consume the authorization in the same transaction as the effect and audit.
 a := public.jg_issue_operation_authorization(p_operation_id, p_employee_id, p_credential_version, p_required_role);
 e := jg_private.consume_and_audit_command(a, p_operation_id, p_terminal_id, p_session_id,
  p_command_hash, p_employee_id, p_operation_version, p_credential_version, p_required_role, p_correlation_id);
 -- The reference command persists only the operation result.
 UPDATE public.operation_requests SET state = 'confirmed', confirmed_at = clock_timestamp(),
  result = jsonb_build_object('kind','reference_check','synthetic',true,'stock_effect',false,
   'confirmed_by',e,'authorization_id',a)
 WHERE id = p_operation_id AND state = 'prepared';
 IF NOT FOUND THEN RAISE EXCEPTION 'Operation unavailable'; END IF;
 INSERT INTO public.audit_events(employee_id, terminal_id, session_id, operation_id, event_type, correlation_id, details)
 VALUES (e, p_terminal_id, p_session_id, p_operation_id, 'reference_command_executed', p_correlation_id,
  jsonb_build_object('synthetic', true, 'stock_effect', false));
 RETURN p_operation_id;
END $$;
