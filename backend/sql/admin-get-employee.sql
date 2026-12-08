begin;

-- Requires jg_admin_employee_has_pin from admin-list-employees.sql.
create function public.jg_admin_get_employee(p_employee_id uuid)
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
    select jsonb_build_object(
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
    )
    from public.employees as employee
    where employee.id = p_employee_id
  );
end;
$$;

revoke all on function public.jg_admin_get_employee(uuid) from public, anon, authenticated;
grant execute on function public.jg_admin_get_employee(uuid) to authenticated;

commit;
