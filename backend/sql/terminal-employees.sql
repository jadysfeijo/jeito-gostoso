begin;

-- The result type changes from a rowset to a JSON array so PostgREST's row
-- limit cannot truncate the picker.
drop function if exists public.jg_employee_picker();
drop function if exists public.jg_employee_picker(text);
create function public.jg_employee_picker(p_purpose text default 'operator')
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

  if p_purpose not in ('operator', 'catalog_link_barcode') then
    raise invalid_parameter_value using message = 'Invalid terminal employee purpose';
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
    join public.employee_roles r on r.employee_id = e.id
      and (r.role = 'operator' or (p_purpose = 'catalog_link_barcode' and r.role in ('stock_manager', 'administrator')))
    where e.active
  );
end;
$$;

revoke all on function public.jg_employee_picker(text) from public, anon, authenticated, service_role;
grant execute on function public.jg_employee_picker(text) to authenticated;

commit;
