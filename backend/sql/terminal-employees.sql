begin;

-- The result type changes from a rowset to a JSON array so PostgREST's row
-- limit cannot truncate the picker.
drop function if exists public.jg_employee_picker();

-- OQ-M3-01: stock operations (T06 entrada, T07 retirada, T08 transferência,
-- T10 descarte/ajuste) identify any active employee with a terminal role.
-- Employees without a role are never listed. Who may actually confirm each
-- operation is still decided by the PIN confirmation (stock correction stays
-- restricted to stock_manager/administrator with the neutral denial).
create or replace function public.jg_employee_picker(p_purpose text default 'operator')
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

  if p_purpose not in ('operator', 'catalog_link_barcode', 'stock') then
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
    where e.active
      and exists (
        select 1 from public.employee_roles r
        where r.employee_id = e.id
          and (r.role = 'operator'
            or (p_purpose in ('catalog_link_barcode', 'stock') and r.role in ('stock_manager', 'administrator')))
      )
  );
end;
$$;

revoke all on function public.jg_employee_picker(text) from public, anon, authenticated, service_role;
grant execute on function public.jg_employee_picker(text) to authenticated;

commit;
