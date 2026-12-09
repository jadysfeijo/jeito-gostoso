begin;

create function public.jg_admin_list_terminals(p_search text, p_status text)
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
    select coalesce(jsonb_agg(
      jsonb_build_object('id', terminal.id, 'name', terminal.name, 'status', terminal.status)
      order by case terminal.status when 'awaiting_activation' then 0 when 'active' then 1 else 2 end,
        lower(terminal.name), terminal.id
    ), '[]'::jsonb)
    from (
      select id, name, case
        when revoked_at is not null then 'revoked'
        when active then 'active'
        else 'awaiting_activation'
      end as status
      from public.terminals
      where strpos(lower(name), lower(coalesce(p_search, ''))) > 0
    ) as terminal
    where p_status is null or terminal.status = p_status
  );
end;
$$;

revoke all on function public.jg_admin_list_terminals(text, text) from public, anon, authenticated;
grant execute on function public.jg_admin_list_terminals(text, text) to authenticated;

commit;
