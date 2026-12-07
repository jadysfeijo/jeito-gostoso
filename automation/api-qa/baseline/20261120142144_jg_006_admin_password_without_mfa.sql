CREATE OR REPLACE FUNCTION public.jg_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false
 AND EXISTS (
  SELECT 1 FROM public.user_roles r
  JOIN public.admin_employee_links l ON l.user_id = r.user_id
  JOIN public.employees e ON e.id = l.employee_id
  JOIN public.employee_roles er ON er.employee_id = e.id AND er.role = 'administrator'
  WHERE r.user_id = auth.uid() AND r.role = 'administrator' AND e.active
 );
$function$;
CREATE OR REPLACE FUNCTION jg_private.bootstrap_first_admin(p_email text, p_display_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 INSERT INTO public.employees(display_name) VALUES (btrim(p_display_name)) RETURNING id INTO v_emp;
 INSERT INTO public.employee_roles VALUES (v_emp,'administrator');
 INSERT INTO public.user_roles VALUES (v_user,'administrator');
 INSERT INTO public.admin_employee_links VALUES (v_user,v_emp);
 PERFORM jg_private.write_audit('first_admin_bootstrapped', gen_random_uuid(), v_emp, v_user,
  NULL, NULL, NULL, jsonb_build_object('via','sql_editor'));
 RETURN v_emp;
END $function$;
