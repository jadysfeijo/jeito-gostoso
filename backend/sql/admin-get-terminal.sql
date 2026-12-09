begin;

create function public.jg_admin_get_terminal(p_terminal_id uuid)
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
    select jsonb_build_object('id', id, 'name', name, 'status', case
      when revoked_at is not null then 'revoked'
      when active then 'active'
      else 'awaiting_activation'
    end)
    from public.terminals
    where id = p_terminal_id
  );
end;
$$;

revoke all on function public.jg_admin_get_terminal(uuid) from public, anon, authenticated;
grant execute on function public.jg_admin_get_terminal(uuid) to authenticated;

commit;
