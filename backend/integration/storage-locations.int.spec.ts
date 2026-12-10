import { randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

async function admin() {
  const user = await createUser();
  await sql(`with e as (insert into public.employees(display_name) values ($2) returning id), r as
    (insert into public.employee_roles(employee_id, role) select id, 'administrator' from e)
    , u as (insert into public.user_roles(user_id, role) values ($1, 'administrator') returning user_id)
    insert into public.admin_employee_links(user_id, employee_id) select u.user_id, e.id from u cross join e`, [user.id, `Location admin ${user.id}`]);
  return await login(user.email);
}

test('[API-LOCATIONS-AC01] [A11-AC09] [A11-AC10] supports location CRUD, normalized active uniqueness and logical deactivation', async () => {
  const token = await admin();
  const suffix = randomUUID();
  const created = await api('POST', '/admin/catalog/locations', token, { name: `Câmara ${suffix}`, storageType: 'refrigerated' });
  expect(created.status).toBe(201);
  const id = created.body.id;
  expect((await api('POST', '/admin/catalog/locations', token, { name: ` camara ${suffix} `, storageType: 'dry' })).status).toBe(409);
  expect((await api('PATCH', `/admin/catalog/locations/${id}`, token, { name: `Freezer ${suffix}`, storageType: 'frozen' })).body).toMatchObject({ id, entity: 'location' });
  expect((await api('PATCH', `/admin/catalog/locations/${id}`, token, { active: false })).body).toMatchObject({ id, active: false });
  const reused = await api('POST', '/admin/catalog/locations', token, { name: ` freezer ${suffix} `, storageType: 'dry' });
  expect(reused.status).toBe(201);
  expect((await api('PATCH', `/admin/catalog/locations/${id}`, token, { active: true })).status).toBe(409);
  const listed = await api('GET', '/admin/catalog/locations', token);
  expect(listed.body.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: reused.body.id, storageType: 'dry', active: true, terminalCount: 0 })]));
  expect((await sql('select id from public.storage_locations where id = $1', [id]))).toHaveLength(1);
});

test('[API-LOCATIONS-AC02] [A08-AC12] [A08-AC13] assigns and edits an optional default location without changing it on deactivation', async () => {
  const token = await admin();
  const suffix = randomUUID();
  const location = await api('POST', '/admin/catalog/locations', token, { name: `Dry ${suffix}`, storageType: 'dry' });
  const terminal = await api('POST', '/admin/terminals', token, { name: `Location terminal ${suffix}`, defaultLocationId: location.body.id });
  expect(terminal.status).toBe(201);
  const detail = await api('GET', `/admin/terminals/${terminal.body.terminalId}`, token);
  expect(detail.body).toMatchObject({ defaultLocationId: location.body.id, defaultLocationName: `Dry ${suffix}`, defaultLocationType: 'dry' });
  expect((await api('PATCH', `/admin/terminals/${terminal.body.terminalId}`, token, { defaultLocationId: null })).body).toMatchObject({ defaultLocationId: null });
  await api('PATCH', `/admin/terminals/${terminal.body.terminalId}`, token, { defaultLocationId: location.body.id });
  await api('PATCH', `/admin/catalog/locations/${location.body.id}`, token, { active: false });
  const unchanged = await api('GET', `/admin/terminals/${terminal.body.terminalId}`, token);
  expect(unchanged.body.defaultLocationId).toBe(location.body.id);
});

test('[API-LOCATIONS-AC03] [SECURITY_IMPLEMENTATION_GUARDED] requires admin authorization and keeps direct writes unavailable', async () => {
  expect((await api('GET', '/admin/catalog/locations')).status).toBe(401);
  const outsider = await createUser();
  expect((await api('GET', '/admin/catalog/locations', await login(outsider.email))).status).toBe(403);
  const rows = await sql<{ insert_allowed: boolean; update_allowed: boolean }>(`select has_table_privilege('authenticated','public.storage_locations','INSERT') insert_allowed, has_table_privilege('authenticated','public.storage_locations','UPDATE') update_allowed`);
  expect(rows[0]).toEqual({ insert_allowed: false, update_allowed: false });
});
