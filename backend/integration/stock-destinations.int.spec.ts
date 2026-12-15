import { randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

async function admin() {
  const user = await createUser();
  await sql(`with e as (insert into public.employees(display_name) values ($2) returning id),
    er as (insert into public.employee_roles(employee_id, role) select id, 'administrator' from e),
    ur as (insert into public.user_roles(user_id, role) values ($1, 'administrator'))
    insert into public.admin_employee_links(user_id, employee_id) select $1, id from e`, [user.id, `Destination admin ${user.id}`]);
  return { ...user, token: await login(user.email) };
}

test('[API-STOCK-DESTINATIONS-AC01] [SECURITY_IMPLEMENTATION_GUARDED] supports admin CRUD, active lifecycle and normalized uniqueness', async () => {
  const owner = await admin();
  const suffix = randomUUID();
  const created = await api('POST', '/admin/stock/destinations', owner.token, { name: ` CoZinha ${suffix} ` });
  expect(created.status).toBe(201);
  expect(created.body).toMatchObject({ entity: 'withdrawal_destination', id: expect.any(String) });
  expect(created.headers.get('cache-control')).toBe('no-store');
  const id = created.body.id;
  expect((await api('POST', '/admin/stock/destinations', owner.token, { name: `cozinha ${suffix}` })).status).toBe(409);
  expect((await api('PATCH', `/admin/stock/destinations/${id}`, owner.token, { name: ` Produção ${suffix} ` })).status).toBe(200);
  expect((await api('PATCH', `/admin/stock/destinations/${id}`, owner.token, { active: false })).body).toMatchObject({ id, active: false });
  const reused = await api('POST', '/admin/stock/destinations', owner.token, { name: `producao ${suffix}` });
  expect(reused.status).toBe(201);
  expect((await api('PATCH', `/admin/stock/destinations/${id}`, owner.token, { active: true })).status).toBe(409);
  const listed = await api('GET', '/admin/stock/destinations', owner.token);
  expect(listed.status).toBe(200);
  expect(listed.body.items).toEqual(expect.arrayContaining([
    expect.objectContaining({ id, name: `Produção ${suffix}`, active: false }),
    expect.objectContaining({ id: reused.body.id, active: true }),
  ]));
  expect(await sql('select id from public.withdrawal_destinations where id = $1', [id])).toHaveLength(1);
});

test('[API-STOCK-DESTINATIONS-AC02] returns common authorization and validation statuses', async () => {
  expect((await api('GET', '/admin/stock/destinations')).status).toBe(401);
  expect((await api('GET', '/admin/stock/destinations', 'Bearer expired.invalid.token')).status).toBe(401);
  const outsider = await createUser();
  expect((await api('GET', '/admin/stock/destinations', await login(outsider.email))).status).toBe(403);
  const owner = await admin();
  expect((await api('POST', '/admin/stock/destinations', owner.token, { name: '' })).status).toBe(400);
  expect((await api('POST', '/admin/stock/destinations', owner.token, { name: 'x', active: true })).status).toBe(400);
  expect((await api('PATCH', '/admin/stock/destinations/not-a-uuid', owner.token, { active: false })).status).toBe(400);
  expect((await api('PATCH', '/admin/stock/destinations/not-a-uuid', owner.token, { name: 'x', active: false })).status).toBe(400);
});

test('[API-STOCK-DESTINATIONS-AC03] denies direct table and RPC mutation privileges', async () => {
  const privileges = await sql<{ insert_allowed: boolean; update_allowed: boolean; delete_allowed: boolean }>(`select
    has_table_privilege('authenticated', 'public.withdrawal_destinations', 'INSERT') insert_allowed,
    has_table_privilege('authenticated', 'public.withdrawal_destinations', 'UPDATE') update_allowed,
    has_table_privilege('authenticated', 'public.withdrawal_destinations', 'DELETE') delete_allowed`);
  expect(privileges).toEqual([{ insert_allowed: false, update_allowed: false, delete_allowed: false }]);
  expect(await sql<{ allowed: boolean }>(`select has_function_privilege('anon', 'public.jg_admin_create_withdrawal_destination(text,uuid,uuid)', 'EXECUTE') allowed`))
    .toEqual([{ allowed: false }]);
});

test('[API-STOCK-DESTINATIONS-AC04] terminal route exposes only active destinations and requires terminal session', async () => {
  const owner = await admin();
  const firstName = `Terminal kitchen ${randomUUID()}`;
  const first = await api('POST', '/admin/stock/destinations', owner.token, { name: firstName });
  const second = await api('POST', '/admin/stock/destinations', owner.token, { name: `Terminal buffet ${randomUUID()}` });
  await api('PATCH', `/admin/stock/destinations/${second.body.id}`, owner.token, { active: false });
  expect((await api('GET', '/terminal/stock/destinations')).status).toBe(401);
  const device = await createUser();
  await sql('update auth.users set is_anonymous = true where id = $1', [device.id]);
  const deviceToken = await login(device.email);
  expect((await api('GET', '/terminal/stock/destinations', deviceToken)).status).toBe(401);
  const terminal = await api('POST', '/admin/terminals', owner.token, { name: `Destination terminal ${randomUUID()}` });
  const activated = await api('POST', '/terminal/activate', deviceToken, { code: terminal.body.activationCode });
  expect(activated.status).toBe(200);
  const result = await api('GET', '/terminal/stock/destinations', deviceToken);
  expect(result.status).toBe(200);
  expect(result.headers.get('cache-control')).toBe('no-store');
  // Destinations are global to the installation, so other active destinations
  // created by earlier integration cases may also be returned. The contract
  // only requires active destinations to be exposed and inactive ones to be
  // omitted.
  expect(result.body.items).toEqual(expect.arrayContaining([{ id: first.body.id, name: firstName }]));
  expect(result.body.items.some((item: { id: string }) => item.id === second.body.id)).toBe(false);
  await sql('update public.terminals set active = false where id = $1', [terminal.body.terminalId]);
  expect((await api('GET', '/terminal/stock/destinations', deviceToken)).status).toBe(403);
});
