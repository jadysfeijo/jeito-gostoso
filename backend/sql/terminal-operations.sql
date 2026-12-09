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
 reference_hash text;
BEGIN
 IF tid IS NULL THEN
  RAISE SQLSTATE 'PT401' USING MESSAGE = 'Terminal session required';
 END IF;
 sid := (auth.jwt() ->> 'session_id')::uuid;
 IF p_operation_type IS DISTINCT FROM reference_type
  OR p_command IS DISTINCT FROM reference_command
  OR p_idempotency_key IS NULL OR p_correlation_id IS NULL THEN
  RAISE SQLSTATE 'PT400' USING MESSAGE = 'Invalid reference operation';
 END IF;

 reference_hash := jg_private.command_hash(reference_type, reference_command);
 INSERT INTO public.operation_requests
  (terminal_id, session_id, operation_type, idempotency_key, command, command_hash, state)
 VALUES
  (tid, sid, reference_type, p_idempotency_key, reference_command, reference_hash, 'prepared')
 ON CONFLICT (terminal_id, idempotency_key) DO NOTHING
 RETURNING id INTO new_id;

 IF new_id IS NULL THEN
  -- A separate statement sees the winner after the unique-index wait at READ COMMITTED.
  SELECT * INTO existing FROM public.operation_requests
   WHERE terminal_id = tid AND idempotency_key = p_idempotency_key;
  IF NOT FOUND OR existing.session_id IS DISTINCT FROM sid
   OR existing.operation_type IS DISTINCT FROM reference_type
   OR existing.command IS DISTINCT FROM reference_command
   OR existing.command_hash IS DISTINCT FROM reference_hash THEN
   RAISE SQLSTATE 'PT409' USING MESSAGE = 'Idempotency key already used';
  END IF;
  RETURN existing.id;
 END IF;

 PERFORM jg_private.write_audit('operation_prepared', p_correlation_id, NULL, NULL,
  tid, sid, new_id, jsonb_build_object('operation_type', reference_type, 'command_hash', reference_hash));
 RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_prepare_operation(text,uuid,jsonb,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.jg_prepare_operation(text,uuid,jsonb,uuid) TO authenticated;
