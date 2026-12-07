-- PROPOSTA PARA APROVACAO. NAO EXECUTADA.
-- Confirmar projeto e revisar conflitos antes de executar no SQL Editor.
-- Transacao falha por inteiro se objetos com esses nomes ja existirem.
BEGIN;
CREATE SCHEMA jg_private;
REVOKE ALL ON SCHEMA jg_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA jg_private TO service_role;
CREATE TYPE public.jg_employee_role AS ENUM ('administrator', 'stock_manager', 'operator');

CREATE TABLE public.employees (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 120),
 active boolean NOT NULL DEFAULT true,
 credential_version bigint NOT NULL DEFAULT 1 CHECK (credential_version > 0),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.employees TO authenticated;
GRANT ALL ON public.employees TO service_role;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.employee_roles (
 employee_id uuid NOT NULL REFERENCES public.employees(id),
 role public.jg_employee_role NOT NULL,
 PRIMARY KEY (employee_id, role)
);
GRANT SELECT ON public.employee_roles TO authenticated;
GRANT ALL ON public.employee_roles TO service_role;
ALTER TABLE public.employee_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL CHECK (role = 'administrator'),
 PRIMARY KEY (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.admin_employee_links (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 employee_id uuid NOT NULL UNIQUE REFERENCES public.employees(id)
);
GRANT SELECT ON public.admin_employee_links TO authenticated;
GRANT ALL ON public.admin_employee_links TO service_role;
ALTER TABLE public.admin_employee_links ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.terminals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
 auth_user_id uuid UNIQUE REFERENCES auth.users(id),
 active boolean NOT NULL DEFAULT false,
 created_by uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 activated_at timestamptz,
 revoked_at timestamptz,
 CHECK (NOT active OR (auth_user_id IS NOT NULL AND activated_at IS NOT NULL AND revoked_at IS NULL))
);
GRANT SELECT ON public.terminals TO authenticated;
GRANT ALL ON public.terminals TO service_role;
ALTER TABLE public.terminals ENABLE ROW LEVEL SECURITY;

CREATE TABLE jg_private.terminal_enrollments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 terminal_id uuid NOT NULL REFERENCES public.terminals(id),
 token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 expires_at timestamptz NOT NULL,
 used_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (expires_at > created_at)
);
CREATE TABLE jg_private.terminal_sessions (
 session_id uuid PRIMARY KEY,
 terminal_id uuid NOT NULL REFERENCES public.terminals(id),
 auth_user_id uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz
);
CREATE INDEX terminal_sessions_terminal_idx ON jg_private.terminal_sessions(terminal_id);
CREATE TABLE jg_private.employee_credentials (
 employee_id uuid PRIMARY KEY REFERENCES public.employees(id),
 encoded_hash text NOT NULL CHECK (length(encoded_hash) BETWEEN 20 AND 2048),
 algorithm text NOT NULL CHECK (algorithm IN ('argon2id', 'pbkdf2-sha256')),
 parameters jsonb NOT NULL CHECK (jsonb_typeof(parameters) = 'object'),
 pepper_version integer NOT NULL CHECK (pepper_version > 0),
 credential_version bigint NOT NULL CHECK (credential_version > 0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
-- PIN, salt embutido no hash e parametros: acesso exclusivo do servidor.
-- Exatamente 6 digitos sera validado no servidor; esta tabela NUNCA recebe PIN puro.
CREATE TABLE jg_private.pin_attempts (
 scope text NOT NULL CHECK (scope IN ('employee', 'terminal', 'origin')),
 subject_hash text NOT NULL CHECK (subject_hash ~ '^[0-9a-f]{64}$'),
 window_started_at timestamptz NOT NULL,
 failure_count integer NOT NULL CHECK (failure_count >= 0),
 -- Tentativas admitidas (inclusive as bem-sucedidas) na janela atual.
 attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
 block_level integer NOT NULL DEFAULT 0 CHECK (block_level >= 0),
 blocked_until timestamptz,
 PRIMARY KEY (scope, subject_hash)
);

CREATE TABLE public.operation_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 terminal_id uuid NOT NULL REFERENCES public.terminals(id),
 session_id uuid NOT NULL REFERENCES jg_private.terminal_sessions(session_id),
 operation_type text NOT NULL CHECK (length(operation_type) BETWEEN 1 AND 80),
 idempotency_key uuid NOT NULL,
 version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
 command jsonb NOT NULL CHECK (jsonb_typeof(command) = 'object'),
 command_hash text NOT NULL CHECK (command_hash ~ '^[0-9a-f]{64}$'),
 state text NOT NULL DEFAULT 'prepared' CHECK (state IN ('prepared','confirmed','cancelled')),
 result jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 confirmed_at timestamptz,
 UNIQUE (terminal_id, idempotency_key),
 CHECK ((state = 'confirmed') = (confirmed_at IS NOT NULL)),
 CHECK (state <> 'confirmed' OR result IS NOT NULL)
);
GRANT SELECT ON public.operation_requests TO authenticated;
GRANT ALL ON public.operation_requests TO service_role;
ALTER TABLE public.operation_requests ENABLE ROW LEVEL SECURITY;

CREATE TABLE jg_private.operation_authorizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 operation_id uuid NOT NULL REFERENCES public.operation_requests(id),
 operation_version bigint NOT NULL CHECK (operation_version > 0),
 command_hash text NOT NULL CHECK (command_hash ~ '^[0-9a-f]{64}$'),
 terminal_id uuid NOT NULL REFERENCES public.terminals(id),
 session_id uuid NOT NULL REFERENCES jg_private.terminal_sessions(session_id),
 employee_id uuid NOT NULL REFERENCES public.employees(id),
 credential_version bigint NOT NULL,
 required_role public.jg_employee_role NOT NULL,
 issued_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 used_at timestamptz,
 revoked_at timestamptz,
 CHECK (expires_at > issued_at AND expires_at <= issued_at + interval '120 seconds')
);
CREATE INDEX operation_authorizations_request_idx ON jg_private.operation_authorizations(operation_id);

CREATE TABLE public.audit_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 occurred_at timestamptz NOT NULL DEFAULT now(),
 employee_id uuid REFERENCES public.employees(id),
 admin_user_id uuid REFERENCES auth.users(id),
 terminal_id uuid REFERENCES public.terminals(id),
 session_id uuid,
 operation_id uuid REFERENCES public.operation_requests(id),
 event_type text NOT NULL CHECK (length(event_type) BETWEEN 1 AND 100),
 correlation_id uuid NOT NULL,
 details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object')
);
GRANT SELECT ON public.audit_events TO authenticated;
GRANT SELECT, INSERT ON public.audit_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.audit_events_id_seq TO service_role;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX audit_events_time_idx ON public.audit_events(occurred_at DESC);
CREATE INDEX audit_events_employee_idx ON public.audit_events(employee_id, occurred_at DESC);

GRANT ALL ON ALL TABLES IN SCHEMA jg_private TO service_role;
ALTER TABLE jg_private.terminal_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE jg_private.terminal_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE jg_private.employee_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE jg_private.pin_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE jg_private.operation_authorizations ENABLE ROW LEVEL SECURITY;
-- Sem politicas de acesso de clientes no esquema privado.

CREATE FUNCTION public.jg_is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT coalesce(auth.jwt()->>'aal' = 'aal2', false)
 AND coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false
 AND EXISTS (
  SELECT 1 FROM public.user_roles r
  JOIN public.admin_employee_links l ON l.user_id = r.user_id
  JOIN public.employees e ON e.id = l.employee_id
  JOIN public.employee_roles er ON er.employee_id = e.id AND er.role = 'administrator'
  WHERE r.user_id = auth.uid() AND r.role = 'administrator' AND e.active
 );
$$;
REVOKE ALL ON FUNCTION public.jg_is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_is_admin() TO authenticated, service_role;

CREATE FUNCTION public.jg_terminal_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT t.id FROM public.terminals t
 JOIN jg_private.terminal_sessions s ON s.terminal_id = t.id AND s.auth_user_id = t.auth_user_id
 WHERE t.auth_user_id = auth.uid() AND t.active AND t.revoked_at IS NULL
 AND s.session_id::text = auth.jwt()->>'session_id' AND s.revoked_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public.jg_terminal_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_terminal_id() TO authenticated, service_role;

-- Admin consulta; escrita administrativa ocorre por comandos de servidor auditados.
CREATE POLICY employees_admin_read ON public.employees FOR SELECT TO authenticated USING (public.jg_is_admin());
CREATE POLICY employee_roles_admin_read ON public.employee_roles FOR SELECT TO authenticated USING (public.jg_is_admin());
CREATE POLICY user_roles_own_read ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY admin_links_own_read ON public.admin_employee_links FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY terminals_read ON public.terminals FOR SELECT TO authenticated USING (public.jg_is_admin() OR id = public.jg_terminal_id());
CREATE POLICY requests_read ON public.operation_requests FOR SELECT TO authenticated USING (public.jg_is_admin() OR (terminal_id = public.jg_terminal_id() AND session_id::text = auth.jwt()->>'session_id'));
CREATE POLICY audit_admin_read ON public.audit_events FOR SELECT TO authenticated USING (public.jg_is_admin());
-- Nenhuma politica INSERT/UPDATE/DELETE de cliente.

CREATE FUNCTION public.jg_employee_picker() RETURNS TABLE (id uuid, display_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT e.id, e.display_name FROM public.employees e
 WHERE e.active AND public.jg_terminal_id() IS NOT NULL ORDER BY e.display_name, e.id;
$$;
REVOKE ALL ON FUNCTION public.jg_employee_picker() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.jg_employee_picker() TO authenticated;

CREATE FUNCTION jg_private.reject_audit_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
 BEGIN RAISE EXCEPTION 'Audit events are append-only'; END;
$$;
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON public.audit_events
 FOR EACH STATEMENT EXECUTE FUNCTION jg_private.reject_audit_mutation();
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA jg_private FROM PUBLIC, anon, authenticated;
COMMIT;
