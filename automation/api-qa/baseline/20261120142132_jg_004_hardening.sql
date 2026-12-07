-- PROPOSTA PARA APROVACAO. NAO EXECUTADA. Rodar por ultimo, depois de 001, 002 e 003.
-- Endurecimento: proprietario explicito, privilegios minimos independentes dos
-- padroes do projeto, terminal estritamente anonimo, auditoria de negacoes e
-- cadastro do primeiro administrador sem credencial padrao.
BEGIN;

-- 1. Proprietario explicito de todas as funcoes jg (SECURITY DEFINER executa como ele).
--    postgres e o dono usual dos objetos criados pelo SQL Editor; fixamos para nao depender disso.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE (n.nspname='public' AND p.proname LIKE 'jg\_%') OR n.nspname='jg_private'
 LOOP EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f.sig); END LOOP;
END $$;

-- 2. Privilegios de tabela determinados aqui, sem depender da exposicao automatica.
--    Zera tudo e concede so o necessario: navegador apenas le (filtrado por RLS).
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['employees','employee_roles','user_roles','admin_employee_links',
  'terminals','operation_requests','audit_events'] LOOP
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated, service_role', t);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
  EXECUTE format('GRANT SELECT ON public.%I TO service_role', t);
 END LOOP;
END $$;
-- Escritas acontecem apenas dentro das funcoes (executam como postgres).
-- service_role (servidor) nao altera tabelas diretamente; auditoria nunca e alterada.
REVOKE ALL ON ALL TABLES IN SCHEMA jg_private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE USAGE ON SCHEMA jg_private FROM service_role;
-- Funcoes de jg_private nao ficam alcancaveis pela API; o servidor usa wrappers publicos.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA jg_private FROM PUBLIC, anon, authenticated, service_role;
-- Privilegios padrao restritivos para objetos FUTUROS criados por postgres (dono das
-- migracoes no SQL Editor) em public e jg_private. Cada modulo futuro precisara
-- conceder explicitamente o que expoe, junto com RLS. Afeta tambem futuras tabelas
-- criadas por postgres em public fora deste sistema: e intencional.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
 REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
 REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
 REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA jg_private
 REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA jg_private
 REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA jg_private
 REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;
-- Sem ALTER DEFAULT PRIVILEGES global (sem IN SCHEMA): nao alteramos padroes de
-- outros esquemas/extensoes. LIMITE CONHECIDO DO POSTGRESQL: um REVOKE "IN SCHEMA"
-- nao remove o EXECUTE embutido para PUBLIC nem padroes globais existentes, pois
-- padroes por esquema apenas SOMAM aos globais. Por isso:
--  (a) jg_private continua sem USAGE para anon/authenticated/service_role, entao
--      funcoes futuras ali ficam inalcancaveis mesmo com EXECUTE para PUBLIC;
--  (b) toda funcao futura em public DEVE terminar com
--      REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon, authenticated, service_role;
--      seguido apenas dos GRANT previstos;
--  (c) 005_verify_privileges.sql lista padroes globais existentes (pg_default_acl
--      com defaclnamespace = 0) e falha se qualquer funcao/tabela jg estiver
--      acessivel fora da lista permitida. Deve rodar apos cada migracao.

-- 2a. Leitura da credencial SOMENTE pelo servidor, para comparar o PIN em tempo
--     constante no backend. Nunca exposta a anon/authenticated. Sem esta funcao o
--     servidor nao teria como verificar o PIN (service_role nao usa jg_private).
CREATE FUNCTION public.jg_server_get_pin_credential(p_employee_id uuid)
RETURNS TABLE (encoded_hash text, algorithm text, parameters jsonb,
 pepper_version integer, credential_version bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT c.encoded_hash, c.algorithm, c.parameters, c.pepper_version, c.credential_version
 FROM jg_private.employee_credentials c
 JOIN public.employees e ON e.id = c.employee_id
 WHERE c.employee_id = p_employee_id AND e.active
   AND c.credential_version = e.credential_version;
$$;
ALTER FUNCTION public.jg_server_get_pin_credential(uuid) OWNER TO postgres;

-- 2b. EXECUTE explicito por funcao. O Supabase concede EXECUTE em funcoes novas do
--     esquema public a anon, authenticated e service_role por padrao; aqui fica so o previsto.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p
  JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'jg\_%'
 LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f.sig);
  IF f.proname IN ('jg_record_pin_failure','jg_pin_blocked_until','jg_admit_pin_attempt',
   'jg_issue_operation_authorization','jg_server_audit','jg_server_set_employee_pin',
   'jg_server_get_pin_credential') THEN
   EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  ELSIF f.proname IN ('jg_is_admin','jg_terminal_id') THEN
   EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f.sig);
  ELSE -- jg_admin_*, jg_activate_terminal, jg_prepare_operation, jg_employee_picker
   EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
  END IF;
 END LOOP;
END $$;

-- 3. Terminal: identidade anonima, sessao ativa e terminal nao revogado, tudo lido
--    do JWT verificado pelo Supabase. Conta administrativa nunca vale como terminal.
CREATE OR REPLACE FUNCTION public.jg_terminal_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT t.id FROM public.terminals t
 JOIN jg_private.terminal_sessions s ON s.terminal_id=t.id AND s.auth_user_id=t.auth_user_id
 WHERE auth.uid() IS NOT NULL
  AND coalesce(auth.jwt()->>'role','')='authenticated'
  AND coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
  AND t.auth_user_id=auth.uid() AND t.active AND t.revoked_at IS NULL
  AND s.session_id::text=auth.jwt()->>'session_id' AND s.revoked_at IS NULL;
$$;
ALTER FUNCTION public.jg_terminal_id() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.jg_terminal_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_terminal_id() TO authenticated, service_role;

-- 4. Auditoria de negacoes. Uma excecao desfaz a transacao (inclusive o registro feito
--    dentro dela), por isso o servidor registra a negacao numa chamada separada.
CREATE FUNCTION public.jg_server_audit(p_event_type text, p_correlation_id uuid,
 p_employee_id uuid, p_admin_user_id uuid, p_terminal_id uuid, p_session_id uuid,
 p_operation_id uuid, p_details jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF p_event_type NOT IN ('access_denied','admin_denied','terminal_denied','mfa_required',
  'pin_failed','pin_blocked','pin_attempt_rejected','authorization_rejected',
  'enrollment_rejected','operation_rejected') THEN
  RAISE EXCEPTION 'Unsupported audit event';
 END IF;
 PERFORM jg_private.write_audit(p_event_type, p_correlation_id, p_employee_id, p_admin_user_id,
  p_terminal_id, p_session_id, p_operation_id, coalesce(p_details,'{}'::jsonb));
END $$;
ALTER FUNCTION public.jg_server_audit(text,uuid,uuid,uuid,uuid,uuid,uuid,jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.jg_server_audit(text,uuid,uuid,uuid,uuid,uuid,uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jg_server_audit(text,uuid,uuid,uuid,uuid,uuid,uuid,jsonb) TO service_role;

-- 5. Primeiro administrador. Sem EXECUTE para nenhum papel da API: so roda no SQL Editor,
--    uma unica vez, para uma conta real com e-mail confirmado e TOTP ja verificado.
CREATE FUNCTION jg_private.bootstrap_first_admin(p_email text, p_display_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user uuid; v_emp uuid;
BEGIN
 PERFORM jg_private.lock_admin_topology();
 IF EXISTS (SELECT 1 FROM public.user_roles) THEN
  RAISE EXCEPTION 'An administrator already exists; use the admin screen';
 END IF;
 IF (SELECT count(*) FROM auth.users u WHERE lower(u.email)=lower(btrim(p_email))) <> 1 THEN
  RAISE EXCEPTION 'Email must match exactly one account';
 END IF;
 SELECT u.id INTO v_user FROM auth.users u
  WHERE lower(u.email)=lower(btrim(p_email)) AND u.email_confirmed_at IS NOT NULL
   AND coalesce(u.is_anonymous,false)=false AND u.deleted_at IS NULL
   AND (u.banned_until IS NULL OR u.banned_until < now());
 IF v_user IS NULL THEN RAISE EXCEPTION 'Confirmed, active, non-anonymous account not found'; END IF;
 IF length(btrim(coalesce(p_display_name,''))) NOT BETWEEN 1 AND 120 THEN
  RAISE EXCEPTION 'Invalid display name';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=v_user
  AND f.factor_type::text='totp' AND f.status::text='verified') THEN
  RAISE EXCEPTION 'Account must enroll and verify TOTP before becoming administrator';
 END IF;
 INSERT INTO public.employees(display_name) VALUES (btrim(p_display_name)) RETURNING id INTO v_emp;
 INSERT INTO public.employee_roles VALUES (v_emp,'administrator');
 INSERT INTO public.user_roles VALUES (v_user,'administrator');
 INSERT INTO public.admin_employee_links VALUES (v_user,v_emp);
 PERFORM jg_private.write_audit('first_admin_bootstrapped', gen_random_uuid(), v_emp, v_user,
  NULL, NULL, NULL, jsonb_build_object('via','sql_editor'));
 RETURN v_emp;
END $$;
ALTER FUNCTION jg_private.bootstrap_first_admin(text,text) OWNER TO postgres;
REVOKE ALL ON FUNCTION jg_private.bootstrap_first_admin(text,text) FROM PUBLIC, anon, authenticated, service_role;
-- 6. Ultimo administrador tambem fora das funcoes: apagar a conta em Authentication
--    apaga user_roles/admin_employee_links em cascata. Este gatilho recusa a remocao
--    se ela deixar o sistema sem administrador efetivo.
CREATE FUNCTION jg_private.guard_last_admin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM jg_private.lock_admin_topology();
 IF jg_private.count_active_admins() > 0 AND jg_private.count_active_admins(OLD.user_id) = 0 THEN
  RAISE EXCEPTION 'Cannot remove the last active administrator';
 END IF;
 RETURN OLD;
END $$;
ALTER FUNCTION jg_private.guard_last_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION jg_private.guard_last_admin() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER user_roles_last_admin BEFORE DELETE ON public.user_roles
 FOR EACH ROW EXECUTE FUNCTION jg_private.guard_last_admin();
CREATE TRIGGER admin_links_last_admin BEFORE DELETE ON public.admin_employee_links
 FOR EACH ROW EXECUTE FUNCTION jg_private.guard_last_admin();
COMMIT;
