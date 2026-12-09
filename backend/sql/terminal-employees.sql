begin;

-- The result type changes from a rowset to a JSON array so PostgREST's row
-- limit cannot truncate the picker.
drop function public.jg_employee_picker();
create function public.jg_employee_picker()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.jg_terminal_id() is null then
    raise insufficient_privilege;
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id,
      'displayName', e.display_name,
      'hasPin', exists (
        select 1 from jg_private.employee_credentials c
        where c.employee_id = e.id and c.credential_version = e.credential_version
      )
    ) order by e.display_name collate pg_catalog."pt-BR-x-icu", e.id), '[]'::jsonb)
    from public.employees e
    join public.employee_roles r on r.employee_id = e.id and r.role = 'operator'
    where e.active
  );
end;
$$;

revoke all on function public.jg_employee_picker() from public, anon, authenticated, service_role;
grant execute on function public.jg_employee_picker() to authenticated;

commit;
