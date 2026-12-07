-- M1-07: comando fechado de REFERENCIA (sintetico). Nao movimenta estoque.
-- Depende de 001-006 (operation_requests, jg_issue_operation_authorization,
-- jg_private.consume_and_audit_command). Validado em cluster local descartavel
-- com auth simulado: docs/module-1/sql/harness/run-reference-command.sh
-- Tipo e comando sao FIXOS: operation_type='jg_reference_check' e
-- command='{"kind":"reference_check","v":1}'. Qualquer outro e recusado.
CREATE FUNCTION public.jg_execute_reference_check(
 p_operation_id uuid, p_operation_version bigint, p_command_hash text,
 p_terminal_id uuid, p_session_id uuid, p_employee_id uuid,
 p_credential_version bigint, p_required_role public.jg_employee_role,
 p_correlation_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE o public.operation_requests; a uuid; e uuid;
BEGIN
 IF p_correlation_id IS NULL OR p_required_role IS DISTINCT FROM 'operator'::public.jg_employee_role THEN
  RAISE EXCEPTION 'Operation unavailable';
 END IF;
 -- Lock da operacao primeiro (mesma ordem dos helpers): chamadas concorrentes
 -- serializam aqui e a segunda encontra state='confirmed' e falha sem efeito.
 SELECT * INTO o FROM public.operation_requests WHERE id = p_operation_id FOR UPDATE;
 IF NOT FOUND OR o.state <> 'prepared' OR o.operation_type <> 'jg_reference_check'
  OR o.command <> '{"kind":"reference_check","v":1}'::jsonb
  OR o.command_hash <> jg_private.command_hash(o.operation_type, o.command)
  OR o.version IS DISTINCT FROM p_operation_version OR o.command_hash IS DISTINCT FROM p_command_hash
  OR o.terminal_id IS DISTINCT FROM p_terminal_id OR o.session_id IS DISTINCT FROM p_session_id THEN
  RAISE EXCEPTION 'Operation unavailable';
 END IF;
 -- Emissao (TTL 120s) + consumo unico + auditoria do consumo, na mesma transacao.
 a := public.jg_issue_operation_authorization(p_operation_id, p_employee_id, p_credential_version, p_required_role);
 e := jg_private.consume_and_audit_command(a, p_operation_id, p_terminal_id, p_session_id,
  p_command_hash, p_employee_id, p_operation_version, p_credential_version, p_required_role, p_correlation_id);
 -- Efeito do comando de referencia: somente o resultado persistido da operacao.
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
ALTER FUNCTION public.jg_execute_reference_check(uuid,bigint,text,uuid,uuid,uuid,bigint,public.jg_employee_role,uuid) OWNER TO postgres;
-- Somente o servidor (chave de servico) executa; nunca navegador/anonimo.
REVOKE ALL ON FUNCTION public.jg_execute_reference_check(uuid,bigint,text,uuid,uuid,uuid,bigint,public.jg_employee_role,uuid)
 FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jg_execute_reference_check(uuid,bigint,text,uuid,uuid,uuid,bigint,public.jg_employee_role,uuid)
 TO service_role;
