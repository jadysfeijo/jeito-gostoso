-- PROPOSTA PARA APROVACAO. NAO EXECUTADA.
-- Depende de 001. Funcao privada de consumo NAO e um endpoint de estoque.
BEGIN;
-- Contadores persistentes; locks estaveis serializam escopos distribuidos.
-- Servidor deriva hashes de employee/terminal/origem; cliente nao escolhe chaves.
CREATE FUNCTION public.jg_record_pin_failure(p_employee_hash text, p_terminal_hash text, p_origin_hash text)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE k record; n timestamptz := clock_timestamp(); latest_block timestamptz; b timestamptz;
BEGIN
 IF p_employee_hash !~ '^[0-9a-f]{64}$' OR p_terminal_hash !~ '^[0-9a-f]{64}$' OR p_origin_hash !~ '^[0-9a-f]{64}$'
 OR p_employee_hash IS NULL OR p_terminal_hash IS NULL OR p_origin_hash IS NULL THEN
  RAISE EXCEPTION 'Invalid attempt scope';
 END IF;
 FOR k IN SELECT * FROM (VALUES ('employee',p_employee_hash),('terminal',p_terminal_hash),('origin',p_origin_hash)) AS keys(scope,subject_hash) ORDER BY scope,subject_hash LOOP
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(k.scope || ':' || k.subject_hash, 0));
  INSERT INTO jg_private.pin_attempts(scope,subject_hash,window_started_at,failure_count)
  VALUES(k.scope,k.subject_hash,n,0) ON CONFLICT DO NOTHING;
  UPDATE jg_private.pin_attempts SET
   failure_count = CASE WHEN window_started_at <= n - interval '15 minutes' THEN 1 ELSE failure_count + 1 END,
   window_started_at = CASE WHEN window_started_at <= n - interval '15 minutes' THEN n ELSE window_started_at END
  WHERE scope=k.scope AND subject_hash=k.subject_hash AND (blocked_until IS NULL OR blocked_until <= n);
  -- Proposta progressiva: 15, 30, 60, 120 ... ate 240 minutos.
  -- A mesma chave de funcionario independe do terminal/origem usados no ataque.
  UPDATE jg_private.pin_attempts SET
   blocked_until = n + interval '15 minutes' * power(2, least(block_level,4)),
   block_level = least(block_level + 1,5), failure_count = 0, attempt_count = 0, window_started_at = n
  WHERE scope=k.scope AND subject_hash=k.subject_hash AND failure_count >= 5
  AND (blocked_until IS NULL OR blocked_until <= n);
  SELECT blocked_until INTO b FROM jg_private.pin_attempts WHERE scope=k.scope AND subject_hash=k.subject_hash;
  IF b > n AND (latest_block IS NULL OR b > latest_block) THEN latest_block := b; END IF;
 END LOOP;
 RETURN latest_block;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_record_pin_failure(text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jg_record_pin_failure(text,text,text) TO service_role;

CREATE FUNCTION public.jg_pin_blocked_until(p_employee_hash text,p_terminal_hash text,p_origin_hash text)
RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT max(blocked_until) FROM jg_private.pin_attempts
 WHERE blocked_until > now() AND (scope,subject_hash) IN (
 ('employee',p_employee_hash),('terminal',p_terminal_hash),('origin',p_origin_hash));
$$;
REVOKE ALL ON FUNCTION public.jg_pin_blocked_until(text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jg_pin_blocked_until(text,text,text) TO service_role;

-- Admissao atomica: reservar a tentativa ANTES de verificar o PIN.
-- Conta sucessos concorrentes, nao apenas falhas; o teto de tentativas por
-- janela bloqueia mesmo quando o PIN correto e descoberto por forca bruta.
-- SaIDAS sem nome de coluna da tabela para nao colidir com o plpgsql.
CREATE FUNCTION public.jg_admit_pin_attempt(p_employee_hash text, p_terminal_hash text, p_origin_hash text)
RETURNS TABLE (admitted boolean, blocked_until_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE k record; n timestamptz := clock_timestamp(); b timestamptz; latest timestamptz; ok boolean := true;
BEGIN
 IF p_employee_hash IS NULL OR p_terminal_hash IS NULL OR p_origin_hash IS NULL
  OR p_employee_hash !~ '^[0-9a-f]{64}$' OR p_terminal_hash !~ '^[0-9a-f]{64}$' OR p_origin_hash !~ '^[0-9a-f]{64}$' THEN
  RAISE EXCEPTION 'Invalid attempt scope';
 END IF;
 FOR k IN SELECT * FROM (VALUES ('employee',p_employee_hash),('terminal',p_terminal_hash),('origin',p_origin_hash)) AS keys(scope,subject_hash) ORDER BY scope,subject_hash LOOP
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(k.scope || ':' || k.subject_hash, 0));
  INSERT INTO jg_private.pin_attempts(scope,subject_hash,window_started_at,failure_count,attempt_count)
  VALUES(k.scope,k.subject_hash,n,0,0) ON CONFLICT DO NOTHING;
  SELECT blocked_until INTO b FROM jg_private.pin_attempts WHERE scope=k.scope AND subject_hash=k.subject_hash;
  IF b IS NOT NULL AND b > n THEN
   ok := false;
   IF latest IS NULL OR b > latest THEN latest := b; END IF;
  ELSE
   UPDATE jg_private.pin_attempts SET
    attempt_count = CASE WHEN window_started_at <= n - interval '15 minutes' THEN 1 ELSE attempt_count + 1 END,
    window_started_at = CASE WHEN window_started_at <= n - interval '15 minutes' THEN n ELSE window_started_at END
   WHERE scope=k.scope AND subject_hash=k.subject_hash;
   -- Teto de tentativas por janela; progressivo como o de falhas.
   UPDATE jg_private.pin_attempts SET
    blocked_until = n + interval '15 minutes' * power(2, least(block_level,4)),
    block_level = least(block_level + 1,5), failure_count = 0, attempt_count = 0, window_started_at = n
   WHERE scope=k.scope AND subject_hash=k.subject_hash AND attempt_count >= 10;
   SELECT blocked_until INTO b FROM jg_private.pin_attempts WHERE scope=k.scope AND subject_hash=k.subject_hash;
   IF b IS NOT NULL AND b > n THEN
    ok := false;
    IF latest IS NULL OR b > latest THEN latest := b; END IF;
   END IF;
  END IF;
 END LOOP;
 admitted := ok; blocked_until_at := latest;
 RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_admit_pin_attempt(text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jg_admit_pin_attempt(text,text,text) TO service_role;

-- Chamado pelo backend APOS verificar PIN e usuario/session_id assinados.
-- O backend define required_role a partir do tipo de operacao, nunca do cliente.
CREATE FUNCTION public.jg_issue_operation_authorization(p_operation_id uuid,p_employee_id uuid,p_credential_version bigint,p_required_role public.jg_employee_role)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE o public.operation_requests; e public.employees; a uuid; n timestamptz := clock_timestamp();
BEGIN
 SELECT * INTO o FROM public.operation_requests WHERE id=p_operation_id FOR UPDATE;
 IF NOT FOUND OR o.state <> 'prepared' THEN RAISE EXCEPTION 'Operation unavailable'; END IF;
 SELECT * INTO e FROM public.employees WHERE id=p_employee_id FOR UPDATE;
 IF NOT FOUND OR NOT e.active OR e.credential_version <> p_credential_version THEN RAISE EXCEPTION 'Employee unavailable'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jg_private.employee_credentials c WHERE c.employee_id=e.id AND c.credential_version=e.credential_version)
 OR NOT EXISTS(SELECT 1 FROM public.employee_roles r WHERE r.employee_id=e.id AND r.role=p_required_role) THEN RAISE EXCEPTION 'Permission denied'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.terminals t JOIN jg_private.terminal_sessions s ON s.terminal_id=t.id AND s.auth_user_id=t.auth_user_id
 WHERE t.id=o.terminal_id AND t.active AND t.revoked_at IS NULL AND s.session_id=o.session_id AND s.revoked_at IS NULL) THEN RAISE EXCEPTION 'Terminal revoked'; END IF;
 UPDATE jg_private.operation_authorizations SET revoked_at=n WHERE operation_id=o.id AND used_at IS NULL AND revoked_at IS NULL;
 INSERT INTO jg_private.operation_authorizations(operation_id,operation_version,command_hash,terminal_id,session_id,employee_id,credential_version,required_role,issued_at,expires_at)
 VALUES(o.id,o.version,o.command_hash,o.terminal_id,o.session_id,e.id,e.credential_version,p_required_role,n,n+interval '120 seconds') RETURNING id INTO a;
 RETURN a;
END;
$$;
REVOKE ALL ON FUNCTION public.jg_issue_operation_authorization(uuid,uuid,bigint,public.jg_employee_role) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jg_issue_operation_authorization(uuid,uuid,bigint,public.jg_employee_role) TO service_role;

-- Somente uma futura funcao transacional de dominio pode chamar este helper.
-- Nao conceder EXECUTE a service_role/clientes: evita consumir via chamada avulsa.
-- O dominio deve validar seu tipo/escopo, efetivar comando + resultado + auditoria
-- e consumir autorizacao NA MESMA transacao; nenhum dominio ficticio neste modulo.
CREATE FUNCTION jg_private.consume_operation_authorization(p_authorization_id uuid,p_operation_id uuid,p_terminal_id uuid,p_session_id uuid,p_command_hash text)
RETURNS uuid LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE o public.operation_requests; a jg_private.operation_authorizations; e public.employees;
BEGIN
 SELECT * INTO o FROM public.operation_requests WHERE id=p_operation_id FOR UPDATE;
 IF NOT FOUND OR o.state <> 'prepared' THEN RAISE EXCEPTION 'Operation unavailable'; END IF;
 SELECT * INTO a FROM jg_private.operation_authorizations WHERE id=p_authorization_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Authorization unavailable'; END IF;
 IF a.used_at IS NOT NULL OR a.revoked_at IS NOT NULL OR a.expires_at <= clock_timestamp()
 OR a.operation_id<>o.id OR a.operation_version<>o.version OR a.command_hash<>o.command_hash
 OR a.command_hash IS DISTINCT FROM p_command_hash OR a.terminal_id IS DISTINCT FROM p_terminal_id
 OR a.session_id IS DISTINCT FROM p_session_id OR o.terminal_id<>a.terminal_id OR o.session_id<>a.session_id
 THEN RAISE EXCEPTION 'Authorization invalid'; END IF;
 SELECT * INTO e FROM public.employees WHERE id=a.employee_id FOR UPDATE;
 IF NOT FOUND OR NOT e.active OR e.credential_version<>a.credential_version
 OR NOT EXISTS(SELECT 1 FROM public.employee_roles r WHERE r.employee_id=e.id AND r.role=a.required_role) THEN RAISE EXCEPTION 'Permission denied'; END IF;
 -- Bloqueios mantidos ate fim da transacao impedem revogacao concorrente.
 PERFORM 1 FROM public.terminals t JOIN jg_private.terminal_sessions s ON s.terminal_id=t.id AND s.auth_user_id=t.auth_user_id
 WHERE t.id=a.terminal_id AND t.active AND t.revoked_at IS NULL AND s.session_id=a.session_id AND s.revoked_at IS NULL FOR UPDATE OF t,s;
 IF NOT FOUND THEN RAISE EXCEPTION 'Terminal revoked'; END IF;
 UPDATE jg_private.operation_authorizations SET used_at=clock_timestamp() WHERE id=a.id;
 RETURN e.id;
END;
$$;
REVOKE ALL ON FUNCTION jg_private.consume_operation_authorization(uuid,uuid,uuid,uuid,text) FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
