-- PROPOSTA PARA APROVACAO. NAO EXECUTADA.
-- Depende de 001_identity.sql e 002_security_contracts.sql.
-- Nao cria tabelas de estoque, produto, fiscal nem contas/PIN ficticios.
--
-- Divisao de acesso (decisao de arquitetura):
--  * Funcoes jg_admin_* e de terminal usam o TOKEN DO PROPRIO USUARIO: so assim
--    auth.uid()/auth.jwt() indicam quem realmente chama e o claim aal2 do MFA
--    pode ser exigido. Com a chave do servidor esses claims ficam vazios, por
--    isso essas funcoes NAO sao concedidas a service_role.
--  * O que le credencial privada ou emite autorizacao (002) e exclusivo do
--    servidor (service_role).
--  * O servidor verifica o JWT (assinatura, expiracao, aal2) ANTES de chamar.
BEGIN;

-- ======================= Auditoria (helper privado) =======================
-- Somente funcoes de servidor chamam: o esquema jg_private nao tem USAGE para
-- anon/authenticated, e o dono da funcao e o unico que insere aqui.
CREATE FUNCTION jg_private.write_audit(
 p_event_type text,
 p_correlation_id uuid,
 p_employee_id uuid DEFAULT NULL,
 p_admin_user_id uuid DEFAULT NULL,
 p_terminal_id uuid DEFAULT NULL,
 p_session_id uuid DEFAULT NULL,
 p_operation_id uuid DEFAULT NULL,
 p_details jsonb DEFAULT '{}'::jsonb
) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
 INSERT INTO public.audit_events
  (employee_id, admin_user_id, terminal_id, session_id, operation_id, event_type, correlation_id, details)
 VALUES
  (p_employee_id, p_admin_user_id, p_terminal_id, p_session_id, p_operation_id,
   p_event_type, p_correlation_id, coalesce(p_details, '{}'::jsonb));
$$;
REVOKE ALL ON FUNCTION jg_private.write_audit(text,uuid,uuid,uuid,uuid,uuid,uuid,jsonb)
 FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION jg_private.write_audit(text,uuid,uuid,uuid,uuid,uuid,uuid,jsonb) TO service_role;

-- Administradores efetivos: papel + vinculo + funcionario ativo + papel do funcionario.
-- except_user permite perguntar "se eu remover este, ainda sobra alguem?".
-- except_employee: "se este funcionario deixar de contar (desativado ou sem papel)".
CREATE FUNCTION jg_private.count_active_admins(p_except_user uuid DEFAULT NULL, p_except_employee uuid DEFAULT NULL)
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT count(*) FROM public.user_roles r
 JOIN public.admin_employee_links l ON l.user_id = r.user_id
 JOIN public.employees e ON e.id = l.employee_id AND e.active
 JOIN public.employee_roles er ON er.employee_id = e.id AND er.role = 'administrator'
 WHERE r.role = 'administrator'
  AND (p_except_user IS NULL OR r.user_id <> p_except_user)
  AND (p_except_employee IS NULL OR e.id <> p_except_employee);
$$;
REVOKE ALL ON FUNCTION jg_private.count_active_admins(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Concorrencia: toda funcao que pode reduzir/alterar o conjunto de administradores
-- (desativar funcionario, remover papel, conceder/revogar admin, primeiro admin)
-- pega este mesmo bloqueio transacional ANTES de contar. As chamadas ficam em fila,
-- entao duas remocoes simultaneas nunca enxergam "ainda sobra um" ao mesmo tempo.
CREATE FUNCTION jg_private.lock_admin_topology() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
 SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('jg_admin_topology', 0));
$$;
REVOKE ALL ON FUNCTION jg_private.lock_admin_topology() FROM PUBLIC, anon, authenticated, service_role;

-- ======================= Funcionarios (papel + PIN) =======================
-- Toda escrita administrativa passa por aqui: nada de INSERT direto do app.

CREATE FUNCTION public.jg_admin_create_employee(p_display_name text, p_correlation_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE e public.employees;
BEGIN
 IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
 IF p_display_name IS NULL OR length(btrim(p_display_name)) NOT BETWEEN 1 AND 120 THEN
  RAISE EXCEPTION 'Employee name must have between 1 and 120 characters';
 END IF;
 INSERT INTO public.employees(display_name) VALUES (btrim(p_display_name)) RETURNING * INTO e;
 PERFORM jg_private.write_audit('employee_created', p_correlation_id, e.id, auth.uid(),
  NULL, NULL, NULL, jsonb_build_object('display_name', e.display_name));
 RETURN e.id;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_admin_create_employee(text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_admin_create_employee(text,uuid) TO authenticated;

CREATE FUNCTION public.jg_admin_set_employee_active(p_employee_id uuid, p_active boolean, p_correlation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE e public.employees; n timestamptz := clock_timestamp();
BEGIN
 IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
 PERFORM jg_private.lock_admin_topology();
 SELECT * INTO e FROM public.employees WHERE id = p_employee_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Employee not found'; END IF;
 IF e.active = p_active THEN RETURN; END IF;
 IF NOT p_active AND jg_private.count_active_admins(NULL, p_employee_id) = 0 THEN
  RAISE EXCEPTION 'Cannot deactivate the last active administrator';
 END IF;
 UPDATE public.employees SET active = p_active WHERE id = p_employee_id;
 IF NOT p_active THEN
  -- Desligar corta autorizacoes em aberto. O vinculo de administrador permanece,
  -- mas jg_is_admin() exige employees.active: a conta perde o poder imediatamente
  -- e volta a valer se o funcionario for reativado.
  UPDATE jg_private.operation_authorizations SET revoked_at = n
   WHERE employee_id = p_employee_id AND used_at IS NULL AND revoked_at IS NULL;
 END IF;
 PERFORM jg_private.write_audit(
  CASE WHEN p_active THEN 'employee_reactivated' ELSE 'employee_deactivated' END,
  p_correlation_id, p_employee_id, auth.uid(), NULL, NULL, NULL,
  jsonb_build_object('display_name', e.display_name, 'active', p_active));
END;
$$;
REVOKE ALL ON FUNCTION public.jg_admin_set_employee_active(uuid,boolean,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_admin_set_employee_active(uuid,boolean,uuid) TO authenticated;

-- Conceder/revogar papel de funcionario. Nunca deixa o sistema sem administrador.
CREATE FUNCTION public.jg_admin_set_employee_role(
 p_employee_id uuid, p_role public.jg_employee_role, p_granted boolean, p_correlation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE e public.employees; n timestamptz := clock_timestamp();
BEGIN
 IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
 PERFORM jg_private.lock_admin_topology();
 SELECT * INTO e FROM public.employees WHERE id = p_employee_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Employee not found'; END IF;
 IF NOT p_granted AND p_role = 'administrator'
  AND jg_private.count_active_admins(NULL, p_employee_id) = 0 THEN
  RAISE EXCEPTION 'Cannot remove the last active administrator';
 END IF;
 IF p_granted THEN
  INSERT INTO public.employee_roles(employee_id, role) VALUES (p_employee_id, p_role)
   ON CONFLICT DO NOTHING;
 ELSE
  DELETE FROM public.employee_roles WHERE employee_id = p_employee_id AND role = p_role;
  UPDATE jg_private.operation_authorizations SET revoked_at = n
   WHERE employee_id = p_employee_id AND required_role = p_role
   AND used_at IS NULL AND revoked_at IS NULL;
 END IF;
 PERFORM jg_private.write_audit(
  CASE WHEN p_granted THEN 'employee_role_granted' ELSE 'employee_role_revoked' END,
  p_correlation_id, p_employee_id, auth.uid(), NULL, NULL, NULL,
  jsonb_build_object('role', p_role, 'active', e.active));
END;
$$;
REVOKE ALL ON FUNCTION public.jg_admin_set_employee_role(uuid,public.jg_employee_role,boolean,uuid)
 FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_admin_set_employee_role(uuid,public.jg_employee_role,boolean,uuid) TO authenticated;

-- PIN em duas etapas. O navegador NUNCA envia hash e nao consegue gravar credencial.
-- 1) O administrador (token proprio, aal2) abre um pedido de troca de PIN de 120 s.
-- 2) O servidor recebe o PIN de 6 digitos por HTTPS, valida, calcula PBKDF2-SHA256
--    com sal aleatorio e pepper secreto (WebCrypto no Worker) e grava usando a
--    chave de servidor, consumindo o pedido. Sem pedido valido, nada e gravado.
CREATE TABLE jg_private.pin_change_tickets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 employee_id uuid NOT NULL REFERENCES public.employees(id),
 admin_user_id uuid NOT NULL REFERENCES auth.users(id),
 correlation_id uuid NOT NULL,
 issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 used_at timestamptz,
 CHECK (expires_at > issued_at AND expires_at <= issued_at + interval '120 seconds')
);
ALTER TABLE jg_private.pin_change_tickets ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.jg_admin_begin_pin_change(p_employee_id uuid, p_correlation_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE e public.employees; tk uuid; n timestamptz := clock_timestamp();
BEGIN
 IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
 IF p_correlation_id IS NULL THEN RAISE EXCEPTION 'Correlation id required'; END IF;
 SELECT * INTO e FROM public.employees WHERE id = p_employee_id FOR UPDATE;
 IF NOT FOUND OR NOT e.active THEN RAISE EXCEPTION 'Employee not available'; END IF;
 UPDATE jg_private.pin_change_tickets SET used_at = n
  WHERE employee_id = p_employee_id AND used_at IS NULL;
 INSERT INTO jg_private.pin_change_tickets(employee_id, admin_user_id, correlation_id, issued_at, expires_at)
  VALUES (p_employee_id, auth.uid(), p_correlation_id, n, n + interval '120 seconds') RETURNING id INTO tk;
 PERFORM jg_private.write_audit('employee_pin_change_started', p_correlation_id, p_employee_id,
  auth.uid(), NULL, NULL, NULL, '{}'::jsonb);
 RETURN tk;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_admin_begin_pin_change(uuid,uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.jg_admin_begin_pin_change(uuid,uuid) TO authenticated;

-- Formato aceito (documentado em README): pbkdf2-sha256$<iteracoes>$<sal b64>$<hash b64>
-- com iteracoes >= 600000, sal de 16 bytes e hash de 32 bytes.
CREATE FUNCTION public.jg_server_set_employee_pin(
 p_ticket_id uuid, p_encoded_hash text, p_pepper_version integer)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE tk jg_private.pin_change_tickets; e public.employees; v bigint; it integer;
 parts text[]; n timestamptz := clock_timestamp();
BEGIN
 SELECT * INTO tk FROM jg_private.pin_change_tickets WHERE id = p_ticket_id FOR UPDATE;
 IF NOT FOUND OR tk.used_at IS NOT NULL OR tk.expires_at <= n THEN
  RAISE EXCEPTION 'PIN change request unavailable';
 END IF;
 -- O administrador que abriu o pedido precisa continuar efetivo.
 IF NOT EXISTS (SELECT 1 FROM public.user_roles r
  JOIN public.admin_employee_links l ON l.user_id = r.user_id
  JOIN public.employees ae ON ae.id = l.employee_id AND ae.active
  JOIN public.employee_roles er ON er.employee_id = ae.id AND er.role = 'administrator'
  WHERE r.user_id = tk.admin_user_id AND r.role = 'administrator') THEN
  RAISE EXCEPTION 'Administrator no longer authorized';
 END IF;
 IF p_encoded_hash IS NULL
  OR p_encoded_hash !~ '^pbkdf2-sha256\$[0-9]{6,7}\$[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{43}=$' THEN
  RAISE EXCEPTION 'Invalid credential format';
 END IF;
 parts := string_to_array(p_encoded_hash, '$');
 it := parts[2]::integer;
 IF it < 600000 OR it > 5000000 THEN RAISE EXCEPTION 'Invalid credential cost'; END IF;
 IF p_pepper_version IS NULL OR p_pepper_version < 1 THEN RAISE EXCEPTION 'Invalid pepper version'; END IF;
 SELECT * INTO e FROM public.employees WHERE id = tk.employee_id FOR UPDATE;
 IF NOT FOUND OR NOT e.active THEN RAISE EXCEPTION 'Employee not available'; END IF;
 UPDATE jg_private.pin_change_tickets SET used_at = n WHERE id = tk.id;
 INSERT INTO jg_private.employee_credentials
  (employee_id, encoded_hash, algorithm, parameters, pepper_version, credential_version, updated_at)
 VALUES (e.id, p_encoded_hash, 'pbkdf2-sha256', jsonb_build_object('iterations', it),
  p_pepper_version, e.credential_version, n)
 ON CONFLICT (employee_id) DO UPDATE SET
  encoded_hash = EXCLUDED.encoded_hash, algorithm = EXCLUDED.algorithm,
  parameters = EXCLUDED.parameters, pepper_version = EXCLUDED.pepper_version,
  credential_version = employee_credentials.credential_version + 1, updated_at = n
 RETURNING credential_version INTO v;
 UPDATE public.employees SET credential_version = v WHERE id = e.id;
 UPDATE jg_private.operation_authorizations SET revoked_at = n
  WHERE employee_id = e.id AND used_at IS NULL AND revoked_at IS NULL;
 PERFORM jg_private.write_audit(CASE WHEN v = 1 THEN 'employee_pin_created' ELSE 'employee_pin_reset' END,
  tk.correlation_id, e.id, tk.admin_user_id, NULL, NULL, NULL,
  jsonb_build_object('algorithm', 'pbkdf2-sha256', 'iterations', it,
   'pepper_version', p_pepper_version, 'credential_version', v));
 RETURN v;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_server_set_employee_pin(uuid,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jg_server_set_employee_pin(uuid,text,integer) TO service_role;

-- ======================= Administradores (contas com MFA) =======================
-- Nao ha cadastro publico nem autoatribuicao: só um administrador efetivo concede.
-- O primeiro administrador e criado manualmente pelo proprietario (README).

CREATE FUNCTION public.jg_admin_grant_admin(p_user_id uuid, p_employee_id uuid, p_correlation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE e public.employees; u_anon boolean; u_confirmed timestamptz;
BEGIN
 IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
 PERFORM jg_private.lock_admin_topology();
 SELECT * INTO e FROM public.employees WHERE id = p_employee_id FOR UPDATE;
 IF NOT FOUND OR NOT e.active THEN RAISE EXCEPTION 'Employee not available'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.employee_roles WHERE employee_id = p_employee_id
  AND role = 'administrator') THEN RAISE EXCEPTION 'Employee has no administrator role'; END IF;
 -- Supabase Auth guarda usuarios anonimos na coluna auth.users.is_anonymous.
 SELECT u.is_anonymous, u.email_confirmed_at INTO u_anon, u_confirmed
  FROM auth.users u WHERE u.id = p_user_id AND u.deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Auth user not found'; END IF;
 IF coalesce(u_anon, false) OR EXISTS (SELECT 1 FROM public.terminals t WHERE t.auth_user_id = p_user_id) THEN
  RAISE EXCEPTION 'Cannot grant administrator to a device identity';
 END IF;
 IF u_confirmed IS NULL THEN RAISE EXCEPTION 'Administrator email must be confirmed'; END IF;
 INSERT INTO public.user_roles(user_id, role) VALUES (p_user_id, 'administrator')
  ON CONFLICT DO NOTHING;
 INSERT INTO public.admin_employee_links(user_id, employee_id)
  VALUES (p_user_id, p_employee_id)
  ON CONFLICT (user_id) DO UPDATE SET employee_id = EXCLUDED.employee_id;
 PERFORM jg_private.write_audit('admin_granted', p_correlation_id, p_employee_id,
  auth.uid(), NULL, NULL, NULL, jsonb_build_object('target_user_id', p_user_id));
END;
$$;
REVOKE ALL ON FUNCTION public.jg_admin_grant_admin(uuid,uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_admin_grant_admin(uuid,uuid,uuid) TO authenticated;

CREATE FUNCTION public.jg_admin_revoke_admin(p_user_id uuid, p_correlation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE l public.admin_employee_links;
BEGIN
 IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
 PERFORM jg_private.lock_admin_topology();
 SELECT * INTO l FROM public.admin_employee_links WHERE user_id = p_user_id;
 IF jg_private.count_active_admins(p_user_id) = 0 THEN
  RAISE EXCEPTION 'Cannot remove the last active administrator';
 END IF;
 DELETE FROM public.user_roles WHERE user_id = p_user_id;
 DELETE FROM public.admin_employee_links WHERE user_id = p_user_id;
 PERFORM jg_private.write_audit('admin_revoked', p_correlation_id, l.employee_id,
  auth.uid(), NULL, NULL, NULL, jsonb_build_object('target_user_id', p_user_id));
END;
$$;
REVOKE ALL ON FUNCTION public.jg_admin_revoke_admin(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_admin_revoke_admin(uuid,uuid) TO authenticated;

-- ======================= Terminais =======================

CREATE FUNCTION public.jg_admin_create_terminal(p_name text, p_correlation_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE t public.terminals;
BEGIN
 IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 120 THEN
  RAISE EXCEPTION 'Terminal name must have between 1 and 120 characters';
 END IF;
 INSERT INTO public.terminals(name, created_by, active)
  VALUES (btrim(p_name), auth.uid(), false) RETURNING * INTO t;
 PERFORM jg_private.write_audit('terminal_created', p_correlation_id, NULL, auth.uid(),
  t.id, NULL, NULL, jsonb_build_object('name', t.name));
 RETURN t.id;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_admin_create_terminal(text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_admin_create_terminal(text,uuid) TO authenticated;

-- Convite de ativacao: o token puro e devolvido UMA vez ao administrador;
-- so o hash de 64 hex e gravado. Cada novo convite invalida o anterior.
CREATE FUNCTION public.jg_admin_create_terminal_enrollment(p_terminal_id uuid, p_correlation_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE t public.terminals; raw text; n timestamptz := clock_timestamp();
BEGIN
 IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
 SELECT * INTO t FROM public.terminals WHERE id = p_terminal_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Terminal not found'; END IF;
 IF t.active OR t.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'Terminal not available'; END IF;
 UPDATE jg_private.terminal_enrollments SET used_at = n
  WHERE terminal_id = p_terminal_id AND used_at IS NULL;
 -- 122 bits por uuid, gerados por pg_strong_random; sem dependencia de pgcrypto.
 raw := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
 INSERT INTO jg_private.terminal_enrollments(terminal_id, token_hash, created_by, expires_at)
  VALUES (p_terminal_id, encode(sha256(convert_to(raw, 'UTF8')), 'hex'), auth.uid(),
   n + interval '15 minutes');
 PERFORM jg_private.write_audit('terminal_enrollment_created', p_correlation_id, NULL,
  auth.uid(), p_terminal_id, NULL, NULL,
  jsonb_build_object('expires_at', n + interval '15 minutes'));
 RETURN raw;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_admin_create_terminal_enrollment(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_admin_create_terminal_enrollment(uuid,uuid) TO authenticated;

-- Revogacao: bloqueia na hora, mesmo com token ainda valido dentro do prazo.
CREATE FUNCTION public.jg_admin_revoke_terminal(p_terminal_id uuid, p_correlation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE t public.terminals; n timestamptz := clock_timestamp();
BEGIN
 IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
 SELECT * INTO t FROM public.terminals WHERE id = p_terminal_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Terminal not found'; END IF;
 UPDATE public.terminals SET active = false, revoked_at = n
  WHERE id = p_terminal_id AND revoked_at IS NULL;
 UPDATE jg_private.terminal_sessions SET revoked_at = n
  WHERE terminal_id = p_terminal_id AND revoked_at IS NULL;
 UPDATE jg_private.terminal_enrollments SET used_at = n
  WHERE terminal_id = p_terminal_id AND used_at IS NULL;
 UPDATE jg_private.operation_authorizations SET revoked_at = n
  WHERE terminal_id = p_terminal_id AND used_at IS NULL AND revoked_at IS NULL;
 PERFORM jg_private.write_audit('terminal_revoked', p_correlation_id, NULL, auth.uid(),
  p_terminal_id, NULL, NULL, jsonb_build_object('name', t.name));
END;
$$;
REVOKE ALL ON FUNCTION public.jg_admin_revoke_terminal(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_admin_revoke_terminal(uuid,uuid) TO authenticated;

CREATE FUNCTION public.jg_admin_revoke_terminal_session(p_session_id uuid, p_correlation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s jg_private.terminal_sessions; n timestamptz := clock_timestamp();
BEGIN
 IF NOT public.jg_is_admin() THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
 SELECT * INTO s FROM jg_private.terminal_sessions WHERE session_id = p_session_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Session not found'; END IF;
 IF s.revoked_at IS NOT NULL THEN RETURN; END IF;
 UPDATE jg_private.terminal_sessions SET revoked_at = n WHERE session_id = p_session_id;
 UPDATE jg_private.operation_authorizations SET revoked_at = n
  WHERE session_id = p_session_id AND used_at IS NULL AND revoked_at IS NULL;
 PERFORM jg_private.write_audit('terminal_session_revoked', p_correlation_id, NULL,
  auth.uid(), s.terminal_id, p_session_id, NULL, jsonb_build_object('terminal_id', s.terminal_id));
END;
$$;
REVOKE ALL ON FUNCTION public.jg_admin_revoke_terminal_session(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_admin_revoke_terminal_session(uuid,uuid) TO authenticated;

-- ======================= Ativacao do terminal (dispositivo) =======================
-- Chamada pela identidade anonima nativa do proprio dispositivo, com o token do
-- convite. So o hash e comparado; o token puro nunca e gravado.
CREATE FUNCTION public.jg_activate_terminal(p_token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE h text; en jg_private.terminal_enrollments; t public.terminals;
 sid uuid; n timestamptz := clock_timestamp();
BEGIN
 IF p_token IS NULL OR length(p_token) NOT BETWEEN 32 AND 128
  OR p_token !~ '^[0-9a-f]+$' THEN RAISE EXCEPTION 'Invalid activation token'; END IF;
 IF coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) IS NOT TRUE THEN
  RAISE EXCEPTION 'Activation requires a fresh device identity';
 END IF;
 IF auth.jwt() ->> 'session_id' IS NULL
  OR (auth.jwt() ->> 'session_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
  RAISE EXCEPTION 'Activation requires a verified session';
 END IF;
 sid := (auth.jwt() ->> 'session_id')::uuid;
 h := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('enrollment:' || h, 0));
 SELECT * INTO en FROM jg_private.terminal_enrollments WHERE token_hash = h FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Activation token not found'; END IF;
 IF en.used_at IS NOT NULL OR en.expires_at <= n THEN RAISE EXCEPTION 'Activation token expired'; END IF;
 SELECT * INTO t FROM public.terminals WHERE id = en.terminal_id FOR UPDATE;
 IF NOT FOUND OR t.active OR t.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'Terminal not available'; END IF;
 IF t.auth_user_id IS NOT NULL AND t.auth_user_id <> auth.uid() THEN
  RAISE EXCEPTION 'Terminal already bound to another device';
 END IF;
 UPDATE public.terminals SET auth_user_id = auth.uid(), active = true, activated_at = n
  WHERE id = t.id;
 UPDATE jg_private.terminal_enrollments SET used_at = n WHERE id = en.id;
 INSERT INTO jg_private.terminal_sessions(session_id, terminal_id, auth_user_id)
  VALUES (sid, t.id, auth.uid());
 PERFORM jg_private.write_audit('terminal_activated', gen_random_uuid(), NULL, NULL,
  t.id, sid, NULL, jsonb_build_object('enrollment_id', en.id));
 RETURN t.id;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_activate_terminal(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_activate_terminal(text) TO authenticated;

-- ======================= Comandos de operacao (imutaveis) =======================
-- O terminal prepara e nao confirma: o comando fica gravado como foi recebido,
-- sem politica de UPDATE/DELETE para clientes, e a confirmacao so ocorre por
-- autorizacao emitida apos validacao de PIN (002).
-- Hash canonico, calculado SO no PostgreSQL (documentado em README):
--   sha256( UTF-8 de jsonb_build_object('v',1,'type',<tipo>,'command',<comando>)::text )
-- A saida textual de jsonb e deterministica: chaves ordenadas, duplicatas removidas,
-- espacos normalizados. O cliente nunca envia hash.
CREATE FUNCTION jg_private.command_hash(p_operation_type text, p_command jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
 SELECT encode(sha256(convert_to(
  jsonb_build_object('v', 1, 'type', p_operation_type, 'command', p_command)::text, 'UTF8')), 'hex');
$$;
REVOKE ALL ON FUNCTION jg_private.command_hash(text,jsonb) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.jg_prepare_operation(
 p_operation_type text, p_idempotency_key uuid, p_command jsonb, p_correlation_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE tid uuid; sid uuid; new_id uuid; o public.operation_requests; p_command_hash text;
BEGIN
 tid := public.jg_terminal_id();
 IF tid IS NULL THEN RAISE EXCEPTION 'Terminal session required'; END IF;
 IF auth.jwt() ->> 'session_id' IS NULL
  OR (auth.jwt() ->> 'session_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
  RAISE EXCEPTION 'Terminal session required';
 END IF;
 sid := (auth.jwt() ->> 'session_id')::uuid;
 IF p_operation_type IS NULL OR length(btrim(p_operation_type)) NOT BETWEEN 1 AND 80 THEN
  RAISE EXCEPTION 'Operation type is required';
 END IF;
 IF p_command IS NULL OR jsonb_typeof(p_command) <> 'object' THEN
  RAISE EXCEPTION 'Command must be an object';
 END IF;
 IF p_idempotency_key IS NULL OR p_correlation_id IS NULL THEN
  RAISE EXCEPTION 'Idempotency and correlation ids are required';
 END IF;
 IF octet_length(p_command::text) > 65536 THEN RAISE EXCEPTION 'Command too large'; END IF;
 p_command_hash := jg_private.command_hash(btrim(p_operation_type), p_command);
 INSERT INTO public.operation_requests
  (terminal_id, session_id, operation_type, idempotency_key, command, command_hash, state)
 VALUES
  (tid, sid, btrim(p_operation_type), p_idempotency_key, p_command, p_command_hash, 'prepared')
 ON CONFLICT (terminal_id, idempotency_key) DO NOTHING
 RETURNING id INTO new_id;
 IF new_id IS NULL THEN
  SELECT * INTO o FROM public.operation_requests
   WHERE terminal_id = tid AND idempotency_key = p_idempotency_key;
  IF o.command_hash <> p_command_hash THEN
   RAISE EXCEPTION 'Idempotency key already used with a different command';
  END IF;
  RETURN o.id;
 END IF;
 PERFORM jg_private.write_audit('operation_prepared', p_correlation_id, NULL, NULL,
  tid, sid, new_id,
  jsonb_build_object('operation_type', btrim(p_operation_type), 'command_hash', p_command_hash));
 RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_prepare_operation(text,uuid,jsonb,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_prepare_operation(text,uuid,jsonb,uuid) TO authenticated;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA jg_private FROM PUBLIC, anon, authenticated;
COMMIT;
