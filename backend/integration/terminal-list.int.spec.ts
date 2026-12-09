import { randomBytes, randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

const path = '/admin/terminals';

async function admin() {
  const user = await createUser();
  await sql(`with employee as (
    insert into public.employees (display_name) values ($2) returning id
  ), membership as (
    insert into public.employee_roles (employee_id, role) select id, 'administrator' from employee
  ), granted as (
    insert into public.user_roles (user_id, role) values ($1, 'administrator') returning user_id
  )
  insert into public.admin_employee_links (user_id, employee_id)
    select granted.user_id, employee.id from granted cross join employee`, [user.id, `Terminal admin ${user.id}`]);
  return { ...user, token: await login(user.email) };
}

test('[API-TERM-LIST-AC01] [API-TERM-LIST-AC02] [API-TERM-LIST-AC03] lists real statuses with only the public summary and applies A07 filters', async () => {
  const owner = await admin();
  const device = await createUser();
  const prefix = `Terminais ${randomUUID()}%`;
  const pendingA = { id: randomUUID(), name: `${prefix} Alfa`, status: 'awaiting_activation' };
  const pendingB = { id: randomUUID(), name: `${prefix} Beta`, status: 'awaiting_activation' };
  const active = { id: randomUUID(), name: `${prefix} A`, status: 'active' };
  const revoked = { id: randomUUID(), name: `${prefix} A0`, status: 'revoked' };

  await sql(`insert into public.terminals (id, name, created_by, auth_user_id, active, activated_at, revoked_at)
    values ($1, $2, $9, null, false, null, null),
           ($3, $4, $9, null, false, null, null),
           ($5, $6, $9, $10, true, now(), null),
           ($7, $8, $9, null, false, null, now())`,
  [pendingB.id, pendingB.name, pendingA.id, pendingA.name, active.id, active.name, revoked.id, revoked.name, owner.id, device.id]);
  await sql(`insert into jg_private.terminal_enrollments (terminal_id, token_hash, created_by, expires_at)
    values ($1, $2, $3, now() + interval '15 minutes')`, [pendingA.id, randomBytes(32).toString('hex'), owner.id]);

  const expected = [pendingA, pendingB, active, revoked];
  const unfiltered = await api('GET', path, owner.token);
  expect(unfiltered.status).toBe(200);
  expect(unfiltered.body.items.filter((item: { name: string }) => item.name.startsWith(prefix))).toEqual(expected);

  const search = encodeURIComponent(`  ${prefix.toUpperCase()}  `);
  const filtered = await api('GET', `${path}?search=${search}`, owner.token);
  expect(filtered.status).toBe(200);
  expect(filtered.body).toEqual({ items: expected });

  const pending = await api('GET', `${path}?search=${search}&status=awaiting_activation`, owner.token);
  expect(pending.status).toBe(200);
  expect(pending.body).toEqual({ items: [pendingA, pendingB] });

  const empty = await api('GET', `${path}?search=${encodeURIComponent(pendingA.name)}&status=active`, owner.token);
  expect(empty.status).toBe(200);
  expect(empty.body).toEqual({ items: [] });
  expect((await api('GET', `${path}?status=unknown`, owner.token)).status).toBe(400);
});

test('[API-TERM-LIST-AC01] [API-TERM-LIST-AC03] rejects missing, invalid, non-admin and anonymous credentials', async () => {
  expect((await api('GET', path)).status).toBe(401);
  expect((await api('GET', path, 'invalid')).status).toBe(401);

  const outsider = await createUser();
  const token = await login(outsider.email);
  expect((await api('GET', path, token)).status).toBe(403);

  const device = await createUser();
  await sql('update auth.users set is_anonymous = true where id = $1', [device.id]);
  expect((await api('GET', path, await login(device.email))).status).toBe(403);

  const claims = Buffer.from(token.split('.')[1], 'base64url').toString('utf8');
  await expect(sql(`with caller as materialized (select set_config('request.jwt.claims', $1, true))
    select public.jg_admin_list_terminals('', null) from caller`, [claims]))
    .rejects.toMatchObject({ code: '42501' });
});

test('[API-TERM-LIST-AC03] returns a complete result beyond the PostgREST default row limit', async () => {
  const owner = await admin();
  const prefix = `Terminais ${randomUUID()}`;
  await sql(`insert into public.terminals (name, created_by)
    select $1 || ' ' || lpad(n::text, 4, '0'), $2 from generate_series(1, 1001) as series(n)`,
  [prefix, owner.id]);

  const result = await api('GET', `${path}?search=${encodeURIComponent(prefix)}`, owner.token);
  expect(result.status).toBe(200);
  expect(result.body.items).toHaveLength(1001);
  expect(result.body.items[0].name).toBe(`${prefix} 0001`);
  expect(result.body.items[1000].name).toBe(`${prefix} 1001`);
});
