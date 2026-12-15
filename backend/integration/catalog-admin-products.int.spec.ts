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
  insert into public.admin_employee_links(user_id, employee_id) select $1, id from e`, [user.id, `Products API admin ${user.id}`]);
  return login(user.email);
}

const unique = (prefix: string) => `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2)}`;

test('[API-CAT-ADMIN-PRODUCTS-AC01] lists products with search and catalog filters and returns presentations with codes', async () => {
  const token = await admin();
  const category = await api('POST', '/admin/catalog/categories', token, { name: unique('Products category') });
  const product = await api('POST', '/admin/catalog/products', token, {
    name: unique('Coconut milk'), categoryId: category.body.id, baseUnit: 'ml', controlMode: 'bulk', storageType: 'refrigerated', minStock: 4,
  });
  expect(product.status).toBe(201);
  const presentation = await sql<{ id: string }>(`insert into public.product_presentations(product_id, description, kind, default_content)
    values ($1, 'Bottle', 'unit', 100) returning id`, [product.body.id]);
  await sql(`insert into public.presentation_barcodes(presentation_id, code, symbology) values ($1, 'catalog-${Date.now()}', 'other')`, [presentation[0].id]);

  const listed = await api('GET', `/admin/catalog/products?search=Coconut&categoryId=${category.body.id}&controlMode=bulk&storageType=refrigerated&active=true`, token);
  expect(listed.status).toBe(200);
  expect(listed.headers.get('cache-control')).toBe('no-store');
  expect(listed.body.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: product.body.id, categoryId: category.body.id, minStock: 4 })]));

  const detail = await api('GET', `/admin/catalog/products/${product.body.id}`, token);
  expect(detail.status).toBe(200);
  expect(detail.body.presentations[0].codes[0]).toEqual(expect.objectContaining({ code: expect.stringMatching(/^catalog-/), active: true }));
});

test('[API-CAT-ADMIN-PRODUCTS-AC02] creates, edits, deactivates and reactivates products with M2-R10 and M2-R11 fields', async () => {
  const token = await admin();
  const created = await api('POST', '/admin/catalog/products', token, {
    name: unique('Storage product'), categoryId: null, baseUnit: 'g', controlMode: 'package', storageType: 'dry', minStock: null,
  });
  expect(created.status).toBe(201);
  const id = created.body.id as string;
  expect((await api('PATCH', `/admin/catalog/products/${id}`, token, { storageType: 'frozen', minStock: 8 })).status).toBe(200);
  expect((await api('PATCH', `/admin/catalog/products/${id}`, token, { active: false })).body).toMatchObject({ id, entity: 'product', active: false });
  expect((await api('GET', `/admin/catalog/products?active=false`, token)).body.items).toEqual(expect.arrayContaining([expect.objectContaining({ id, active: false })]));
  expect((await api('PATCH', `/admin/catalog/products/${id}`, token, { active: true })).body).toMatchObject({ id, entity: 'product', active: true });
});

test('[API-CAT-ADMIN-PRODUCTS-AC03] rejects base-unit and control-mode changes after a presentation conversion is locked', async () => {
  const token = await admin();
  const created = await api('POST', '/admin/catalog/products', token, {
    name: unique('Locked product'), categoryId: null, baseUnit: 'g', controlMode: 'bulk', storageType: 'dry', minStock: 1,
  });
  const productId = created.body.id as string;
  await sql(`insert into public.product_presentations(product_id, description, kind, default_content, conversion_locked_at)
    values ($1, 'Locked unit', 'unit', 100, now())`, [productId]);
  expect((await api('PATCH', `/admin/catalog/products/${productId}`, token, { baseUnit: 'ml' })).status).toBe(409);
  expect((await api('PATCH', `/admin/catalog/products/${productId}`, token, { controlMode: 'package' })).status).toBe(409);
  expect((await api('PATCH', `/admin/catalog/products/${productId}`, token, { name: unique('Renamed locked product') })).status).toBe(200);
});

test('[API-CAT-ADMIN-PRODUCTS-AC04] protects product routes and supports below-minimum filtering', async () => {
  expect((await api('GET', '/admin/catalog/products')).status).toBe(401);
  const outsider = await createUser();
  expect((await api('GET', '/admin/catalog/products', await login(outsider.email))).status).toBe(403);
  const token = await admin();
  const belowMinimum = await api('GET', '/admin/catalog/products?belowMinimum=true', token);
  expect(belowMinimum.status).toBe(200);
  expect(Array.isArray(belowMinimum.body.items)).toBe(true);
  expect((await api('GET', '/admin/catalog/products?active=maybe', token)).status).toBe(400);
  expect((await api('GET', '/admin/catalog/products/not-a-uuid', token)).status).toBe(400);
});

test('[API-CAT-ADMIN-PRODUCTS-AC01] product conservation is optional: created, read, cleared and set again', async () => {
  const token = await admin();
  const created = await api('POST', '/admin/catalog/products', token, { name: unique('Optional storage'), baseUnit: 'g', controlMode: 'bulk' });
  expect(created.status).toBe(201);
  expect((await api('GET', `/admin/catalog/products/${created.body.id}`, token)).body).toMatchObject({ storageType: null });
  expect((await api('PATCH', `/admin/catalog/products/${created.body.id}`, token, { storageType: 'frozen' })).status).toBe(200);
  expect((await api('GET', `/admin/catalog/products/${created.body.id}`, token)).body).toMatchObject({ storageType: 'frozen' });
  expect((await api('PATCH', `/admin/catalog/products/${created.body.id}`, token, { storageType: null })).status).toBe(200);
  expect((await api('GET', `/admin/catalog/products/${created.body.id}`, token)).body).toMatchObject({ storageType: null });
  expect((await api('POST', '/admin/catalog/products', token, { name: unique('Bad storage'), baseUnit: 'g', controlMode: 'bulk', storageType: 'warm' })).status).toBe(400);
});
