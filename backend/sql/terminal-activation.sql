-- Issue the invitation in the same transaction as creation. The existing
-- enrollment RPC is internal to this operation, including for administrators.
BEGIN;

-- Keep the creation primitive internal so callers cannot strand a terminal
-- without an invitation by bypassing the atomic entry point.
REVOKE ALL ON FUNCTION public.jg_admin_create_terminal(text, uuid)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.jg_admin_create_terminal_enrollment(p_terminal_id uuid, p_correlation_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE t public.terminals; raw text; issued_at timestamptz;
BEGIN
 IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
 SELECT * INTO t FROM public.terminals WHERE id = p_terminal_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Terminal not found'; END IF;
 IF t.active OR t.revoked_at IS NOT NULL OR EXISTS (
  SELECT 1 FROM jg_private.terminal_enrollments WHERE terminal_id = p_terminal_id
 ) THEN
  RAISE SQLSTATE 'PT409' USING MESSAGE = 'Terminal not available for enrollment';
 END IF;

 -- Write the locked row so a concurrent issuer with an older snapshot
 -- gets a serialization failure even at REPEATABLE READ.
 UPDATE public.terminals SET active = false WHERE id = p_terminal_id;
 issued_at := clock_timestamp();
 raw := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
 INSERT INTO jg_private.terminal_enrollments(terminal_id, token_hash, created_by, created_at, expires_at)
 VALUES (p_terminal_id, encode(sha256(convert_to(raw, 'UTF8')), 'hex'), auth.uid(),
  issued_at, issued_at + interval '15 minutes');
 PERFORM jg_private.write_audit('terminal_enrollment_created', p_correlation_id, NULL,
  auth.uid(), p_terminal_id, NULL, NULL,
  jsonb_build_object('expires_at', issued_at + interval '15 minutes'));
 RETURN raw;
END;
$$;

REVOKE ALL ON FUNCTION public.jg_admin_create_terminal_enrollment(uuid, uuid)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.jg_admin_create_terminal_with_code(p_name text, p_correlation_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE terminal_id uuid; code text; expires_at timestamptz;
BEGIN
 terminal_id := public.jg_admin_create_terminal(p_name, p_correlation_id);
 code := public.jg_admin_create_terminal_enrollment(terminal_id, p_correlation_id);
 SELECT e.expires_at INTO STRICT expires_at FROM jg_private.terminal_enrollments e
  WHERE e.token_hash = encode(sha256(convert_to(code, 'UTF8')), 'hex');
 RETURN jsonb_build_object('terminalId', terminal_id, 'activationCode', code, 'expiresAt', expires_at);
END;
$$;
ALTER FUNCTION public.jg_admin_create_terminal_with_code(text, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.jg_admin_create_terminal_with_code(text, uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.jg_admin_create_terminal_with_code(text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.jg_activate_terminal(p_token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE en jg_private.terminal_enrollments; t public.terminals;
 sid uuid; uid uuid := auth.uid(); redeemed_at timestamptz;
BEGIN
 IF p_token IS NULL OR length(p_token) <> 64 OR p_token ~ '[^0-9a-f]' THEN
  RAISE SQLSTATE 'PT400' USING MESSAGE = 'Invalid activation code';
 END IF;
 IF auth.jwt()->>'role' IS DISTINCT FROM 'authenticated'
  OR auth.jwt()->>'is_anonymous' IS DISTINCT FROM 'true'
  OR coalesce(auth.jwt()->>'session_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
  RAISE SQLSTATE 'PT401' USING MESSAGE = 'Invalid device session';
 END IF;
 sid := (auth.jwt()->>'session_id')::uuid;
 IF NOT EXISTS (
  SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id = s.user_id
  WHERE s.id = sid AND s.user_id = uid AND u.is_anonymous
   AND (s.not_after IS NULL OR s.not_after > clock_timestamp())
 ) THEN
  RAISE SQLSTATE 'PT401' USING MESSAGE = 'Invalid device session';
 END IF;

 SELECT * INTO en FROM jg_private.terminal_enrollments
  WHERE token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
 IF NOT FOUND THEN
  RAISE SQLSTATE 'PT409' USING MESSAGE = 'Activation code unavailable';
 END IF;
 -- Lock in the same order as terminal revocation, then re-read the invitation.
 SELECT * INTO t FROM public.terminals WHERE id = en.terminal_id FOR UPDATE;
 SELECT * INTO en FROM jg_private.terminal_enrollments WHERE id = en.id FOR UPDATE;
 redeemed_at := clock_timestamp();
 IF en.id IS NULL OR t.id IS NULL OR t.active OR t.revoked_at IS NOT NULL
  OR en.used_at IS NOT NULL OR en.expires_at <= redeemed_at
  OR (t.auth_user_id IS NOT NULL AND t.auth_user_id <> uid) THEN
  RAISE SQLSTATE 'PT409' USING MESSAGE = 'Activation code unavailable';
 END IF;

 UPDATE public.terminals SET auth_user_id = uid, active = true, activated_at = redeemed_at
  WHERE id = t.id;
 UPDATE jg_private.terminal_enrollments SET used_at = redeemed_at WHERE id = en.id;
 INSERT INTO jg_private.terminal_sessions(session_id, terminal_id, auth_user_id)
  VALUES (sid, t.id, uid);
 PERFORM jg_private.write_audit('terminal_activated', gen_random_uuid(), NULL, NULL,
  t.id, sid, NULL, jsonb_build_object('enrollment_id', en.id));
 RETURN t.id;
END;
$$;

CREATE FUNCTION public.jg_activate_terminal_with_name(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE terminal_id uuid; terminal_name text;
BEGIN
 terminal_id := public.jg_activate_terminal(p_token);
 SELECT t.name INTO STRICT terminal_name FROM public.terminals t WHERE t.id = terminal_id;
 RETURN jsonb_build_object('terminalId', terminal_id, 'name', terminal_name);
END;
$$;
ALTER FUNCTION public.jg_activate_terminal_with_name(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.jg_activate_terminal_with_name(text)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.jg_activate_terminal_with_name(text) TO authenticated;

-- A signed token whose Auth session has ended cannot resume the terminal.
CREATE OR REPLACE FUNCTION public.jg_terminal_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT t.id FROM public.terminals t
 JOIN jg_private.terminal_sessions s ON s.terminal_id = t.id AND s.auth_user_id = t.auth_user_id
 JOIN auth.sessions a ON a.id = s.session_id AND a.user_id = s.auth_user_id
 JOIN auth.users u ON u.id = a.user_id AND u.is_anonymous
 WHERE auth.jwt()->>'role' = 'authenticated'
  AND auth.jwt()->>'is_anonymous' = 'true'
  AND t.auth_user_id = auth.uid() AND t.active AND t.revoked_at IS NULL
  AND s.session_id::text = auth.jwt()->>'session_id' AND s.revoked_at IS NULL
  AND (a.not_after IS NULL OR a.not_after > statement_timestamp());
$$;

COMMIT;
