import { api, createUser, login, sql } from './fixture';

async function admin() {
  const user = await createUser();
  await sql(`with e as (
    insert into public.employees(display_name) values ($2) returning id
  ), er as (
    insert into public.employee_roles(employee_id, role) select id, 'administrator' from e
  ), ur as (
    insert into public.user_roles(user_id, role) values ($1, 'administrator')
  )
  insert into public.admin_employee_links(user_id, employee_id) select $1, id from e`, [user.id, `Catalog API admin ${user.id}`]);
  return login(user.email);
}

test('[API-CAT-ADMIN-REFS-AC01] requires an authenticated administrator and no-store responses', async () => {
  const noToken = await api('GET', '/admin/catalog/categories');
  expect(noToken.status).toBe(401);
  const outsider = await createUser();
  const denied = await api('GET', '/admin/catalog/brands', await login(outsider.email));
  expect(denied.status).toBe(403);
  const token = await admin();
  const response = await api('GET', '/admin/catalog/categories', token);
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(Array.isArray(response.body.items)).toBe(true);
});

test('[API-CAT-ADMIN-REFS-AC02] creates, lists and edits categories and brands', async () => {
  const token = await admin();
  const suffix = Date.now() + '-' + Math.random().toString(36).slice(2);
  const category = await api('POST', '/admin/catalog/categories', token, { name: `API category ${suffix}` });
  const brand = await api('POST', '/admin/catalog/brands', token, { name: `API brand ${suffix}` });
  expect(category.status).toBe(201); expect(category.body.entity).toBe('category');
  expect(brand.status).toBe(201); expect(brand.body.entity).toBe('brand');
  expect(category.headers.get('cache-control')).toBe('no-store');
  const categoryId = category.body.id as string;
  const brandId = brand.body.id as string;
  expect((await api('PATCH', `/admin/catalog/categories/${categoryId}`, token, { name: `API category edited ${suffix}` })).status).toBe(200);
  expect((await api('PATCH', `/admin/catalog/brands/${brandId}`, token, { name: `API brand edited ${suffix}` })).status).toBe(200);
  const categories = await api('GET', '/admin/catalog/categories', token);
  const brands = await api('GET', '/admin/catalog/brands', token);
  expect(categories.body.items).toEqual(expect.arrayContaining([{ id: categoryId, name: `API category edited ${suffix}`, active: true }]));
  expect(brands.body.items).toEqual(expect.arrayContaining([{ id: brandId, name: `API brand edited ${suffix}`, active: true }]));
});

test('[API-CAT-ADMIN-REFS-AC03] activates and deactivates references without deleting them', async () => {
  const token = await admin();
  const suffix = Date.now() + '-' + Math.random().toString(36).slice(2);
  const created = await api('POST', '/admin/catalog/categories', token, { name: `API lifecycle ${suffix}` });
  const id = created.body.id as string;
  expect((await api('PATCH', `/admin/catalog/categories/${id}`, token, { active: false })).body).toMatchObject({ id, entity: 'category', active: false });
  expect((await api('GET', '/admin/catalog/categories', token)).body.items).toEqual(expect.arrayContaining([{ id, name: `API lifecycle ${suffix}`, active: false }]));
  expect((await api('PATCH', `/admin/catalog/categories/${id}`, token, { active: true })).body).toMatchObject({ id, entity: 'category', active: true });
});

test('[API-CAT-ADMIN-REFS-AC04] returns 400 for invalid input and 409 for an active duplicate', async () => {
  const token = await admin();
  const suffix = Date.now() + '-' + Math.random().toString(36).slice(2);
  const first = await api('POST', '/admin/catalog/brands', token, { name: `API duplicate ${suffix}` });
  expect(first.status).toBe(201);
  expect((await api('POST', '/admin/catalog/brands', token, { name: ` api duplicate ${suffix} ` })).status).toBe(409);
  expect((await api('POST', '/admin/catalog/brands', token, { name: '' })).status).toBe(400);
  expect((await api('PATCH', '/admin/catalog/brands/not-a-uuid', token, { active: false })).status).toBe(400);
  expect((await api('PATCH', `/admin/catalog/brands/${first.body.id}`, token, { name: `x`, active: false })).status).toBe(400);
});

test('[API-CAT-ADMIN-REFS-AC05] rejects expired or malformed bearer tokens consistently', async () => {
  expect((await api('GET', '/admin/catalog/brands', 'Bearer expired.invalid.token')).status).toBe(401);
  expect((await api('POST', '/admin/catalog/categories', undefined, { name: 'unauthorized' })).status).toBe(401);
});
