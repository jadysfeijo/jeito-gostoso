BEGIN;
ALTER TABLE public.audit_events
 ADD COLUMN authorization_id uuid REFERENCES jg_private.operation_authorizations(id),
 ADD COLUMN payload_hash text CHECK (payload_hash IS NULL OR payload_hash ~ '^[0-9a-f]{64}$');
CREATE UNIQUE INDEX command_audit_authorization_once ON public.audit_events(authorization_id)
 WHERE authorization_id IS NOT NULL;
CREATE INDEX command_authorization_expiration ON jg_private.operation_authorizations(expires_at)
 WHERE used_at IS NULL AND revoked_at IS NULL;

-- GRANTS/RLS: nao expor helper em public, nem a service_role via RPC.
-- audit_events conserva RLS/admin SELECT; escrita apenas pelo dono da funcao.
-- Nenhuma politica INSERT/UPDATE/DELETE de navegador e nenhum novo GRANT de escrita.
REVOKE ALL ON FUNCTION jg_private.consume_operation_authorization(uuid,uuid,uuid,uuid,text)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION jg_private.consume_and_audit_command(
 p_authorization_id uuid,p_operation_id uuid,p_terminal_id uuid,p_session_id uuid,
 p_command_hash text,p_employee_id uuid,p_operation_version bigint,
 p_credential_version bigint,p_required_role public.jg_employee_role,p_correlation_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE a jg_private.operation_authorizations; e uuid;
BEGIN
 -- Mesmo lock order do helper: operacao, autorizacao, funcionario, terminal/sessao.
 PERFORM 1 FROM public.operation_requests WHERE id=p_operation_id FOR UPDATE;
 SELECT * INTO a FROM jg_private.operation_authorizations WHERE id=p_authorization_id FOR UPDATE;
 IF NOT FOUND OR p_correlation_id IS NULL OR a.employee_id IS DISTINCT FROM p_employee_id
 OR a.operation_version IS DISTINCT FROM p_operation_version
 OR a.credential_version IS DISTINCT FROM p_credential_version
 OR a.required_role IS DISTINCT FROM p_required_role THEN
  RAISE EXCEPTION 'Authorization unavailable';
 END IF;
 e := jg_private.consume_operation_authorization(p_authorization_id,p_operation_id,
  p_terminal_id,p_session_id,p_command_hash);
 INSERT INTO public.audit_events(employee_id,terminal_id,session_id,operation_id,
  event_type,correlation_id,authorization_id,payload_hash,details)
 VALUES(e,p_terminal_id,p_session_id,p_operation_id,'command_authorization_consumed',
  p_correlation_id,p_authorization_id,p_command_hash,
  jsonb_build_object('credential_version',p_credential_version,'required_role',p_required_role));
 RETURN e;
END $$;
ALTER FUNCTION jg_private.consume_and_audit_command(uuid,uuid,uuid,uuid,text,uuid,bigint,bigint,public.jg_employee_role,uuid)
 OWNER TO postgres;
REVOKE ALL ON FUNCTION jg_private.consume_and_audit_command(uuid,uuid,uuid,uuid,text,uuid,bigint,bigint,public.jg_employee_role,uuid)
 FROM PUBLIC, anon, authenticated, service_role;
-- A funcao continua privada. Um futuro comando SECURITY DEFINER de dominio
-- validara tipo/payload, consumira, aplicara efeito e resultado na mesma transacao.
-- Nao conceder EXECUTE avulso nem criar endpoint generico para satisfazer testes.
COMMIT;
