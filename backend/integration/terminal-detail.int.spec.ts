import { randomUUID } from 'node:crypto';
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

test('[API-TERM-DETAIL-AC01] [API-TERM-DETAIL-AC02] [API-TERM-DETAIL-AC03] returns only the read-only detail and reflects persisted status changes', async () => {
  const owner = await admin();
  const device = await createUser();
  const id = randomUUID();
  const name = `Terminal ${id}`;
  const detail = `${path}/${id}`;
  await sql('insert into public.terminals (id, name, created_by) values ($1, $2, $3)', [id, name, owner.id]);
  await sql(`insert into jg_private.terminal_enrollments (terminal_id, token_hash, created_by, expires_at)
    values ($1, $2, $3, now() + interval '15 minutes')`, [id, id.replace(/-/g, '').repeat(2), owner.id]);

  const pending = await api('GET', detail, owner.token);
  expect(pending.status).toBe(200);
  expect(pending.body).toEqual({ id, name, status: 'awaiting_activation' });

  expect((await api('PATCH', detail, owner.token, { name: `Renamed ${id}` })).status).toBe(404);

  await sql('update public.terminals set active = true, activated_at = now(), auth_user_id = $2 where id = $1', [id, device.id]);
  const active = await api('GET', detail, owner.token);
  expect(active.status).toBe(200);
  expect(active.body).toEqual({ id, name, status: 'active' });

  await sql('update public.terminals set active = false, revoked_at = now(), auth_user_id = null where id = $1', [id]);
  const revoked = await api('GET', detail, owner.token);
  expect(revoked.status).toBe(200);
  expect(revoked.body).toEqual({ id, name, status: 'revoked' });
});

test('[API-TERM-DETAIL-AC02] [API-TERM-DETAIL-AC03] authorizes before validation or lookup and rejects direct RPC access', async () => {
  const owner = await admin();
  const id = randomUUID();
  const existing = `${path}/${id}`;
  const missing = `${path}/${randomUUID()}`;
  const malformed = `${path}/invalid-id`;
  await sql('insert into public.terminals (id, name, created_by) values ($1, $2, $3)', [id, `Terminal ${id}`, owner.id]);

  const outsider = await createUser();
  const token = await login(outsider.email);
  for (const target of [existing, missing, malformed]) {
    expect((await api('GET', target)).status).toBe(401);
    expect((await api('GET', target, 'invalid')).status).toBe(401);
    expect((await api('GET', target, token)).status).toBe(403);
  }

  await sql('update auth.users set is_anonymous = true where id = $1', [owner.id]);
  const anonymousToken = await login(owner.email);
  expect((await api('GET', existing, anonymousToken)).status).toBe(403);

  for (const deniedToken of [token, anonymousToken]) {
    const claims = Buffer.from(deniedToken.split('.')[1], 'base64url').toString('utf8');
    await expect(sql(`with caller as materialized (select set_config('request.jwt.claims', $1, true))
      select public.jg_admin_get_terminal($2) from caller`, [claims, id]))
      .rejects.toMatchObject({ code: '42501' });
  }

  await sql('update auth.users set is_anonymous = false where id = $1', [owner.id]);
  const adminToken = await login(owner.email);
  expect((await api('GET', malformed, adminToken)).status).toBe(400);
  expect((await api('GET', missing, adminToken)).status).toBe(404);
});
