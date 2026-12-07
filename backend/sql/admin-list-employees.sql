begin;

-- Owned by the trusted migration role, which must be able to execute the
-- existing server credential RPC. Only this boolean crosses the privilege boundary.
create function public.jg_admin_employee_has_pin(p_employee_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
      or (auth.jwt() ->> 'is_anonymous') is distinct from 'false'
      or public.jg_is_admin() is distinct from true then
    raise insufficient_privilege;
  end if;

  return exists (
    select 1 from public.jg_server_get_pin_credential(p_employee_id)
  );
end;
$$;

revoke all on function public.jg_admin_employee_has_pin(uuid) from public, anon, authenticated;
grant execute on function public.jg_admin_employee_has_pin(uuid) to authenticated;

-- A scalar JSON array avoids PostgREST's row limit on set-returning RPCs.
create function public.jg_admin_list_employees()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null
      or (auth.jwt() ->> 'is_anonymous') is distinct from 'false'
      or public.jg_is_admin() is distinct from true then
    raise insufficient_privilege;
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', employee.id,
      'displayName', employee.display_name,
      'active', employee.active,
      'roles', array(
        select distinct membership.role
        from public.employee_roles as membership
        where membership.employee_id = employee.id
        order by membership.role
      ),
      'hasPin', public.jg_admin_employee_has_pin(employee.id)
    ) order by employee.id), '[]'::jsonb)
    from public.employees as employee
  );
end;
$$;

revoke all on function public.jg_admin_list_employees() from public, anon, authenticated;
grant execute on function public.jg_admin_list_employees() to authenticated;

commit;
