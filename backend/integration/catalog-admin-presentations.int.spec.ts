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
  insert into public.admin_employee_links(user_id, employee_id) select $1, id from e`, [user.id, `Presentations API admin ${user.id}`]);
  return login(user.email);
}

const unique = (prefix: string) => `${prefix} ${Date.now()}-${Math.random().toString(36).slice(2)}`;

test('[API-CAT-ADMIN-PRESENTATIONS-AC01] creates, edits and deactivates unit and pack presentations without requiring a barcode', async () => {
  const token = await admin();
  const product = await api('POST', '/admin/catalog/products', token, { name: unique('Presentation product'), categoryId: null, baseUnit: 'g', controlMode: 'bulk', storageType: 'dry', minStock: null });
  const unit = await api('POST', '/admin/catalog/presentations', token, { productId: product.body.id, description: 'Unit 200g', kind: 'unit', defaultContent: 200 });
  expect(unit.status).toBe(201);
  expect(unit.body).toMatchObject({ entity: 'presentation', hasBarcode: false, baseQuantity: 200 });
  const pack = await api('POST', '/admin/catalog/presentations', token, { productId: product.body.id, description: 'Pack 6', kind: 'pack', containedPresentationId: unit.body.id, containedQuantity: 6 });
  expect(pack.status).toBe(201);
  expect(pack.body).toMatchObject({ hasBarcode: false, baseQuantity: 1200 });
  expect((await api('PATCH', `/admin/catalog/presentations/${unit.body.id}`, token, { description: 'Unit edited' })).status).toBe(200);
  expect((await api('PATCH', `/admin/catalog/presentations/${pack.body.id}`, token, { active: false })).body).toMatchObject({ id: pack.body.id, active: false, hasBarcode: false, baseQuantity: 1200 });
  const detail = await api('GET', `/admin/catalog/products/${product.body.id}`, token);
  expect(detail.body.presentations).toEqual(expect.arrayContaining([expect.objectContaining({ id: pack.body.id, active: false, baseQuantity: 1200 })]));
});

test('[API-CAT-ADMIN-PRESENTATIONS-AC02] links, edits and deactivates barcodes and reports the current owner on conflict', async () => {
  const token = await admin();
  const product = await api('POST', '/admin/catalog/products', token, { name: unique('Barcode product'), categoryId: null, baseUnit: 'un', controlMode: 'bulk', storageType: 'dry', minStock: null });
  const first = await api('POST', '/admin/catalog/presentations', token, { productId: product.body.id, description: 'First', kind: 'unit', defaultContent: 1 });
  const second = await api('POST', '/admin/catalog/presentations', token, { productId: product.body.id, description: 'Second', kind: 'unit', defaultContent: 1 });
  const code = `barcode-${Date.now()}`;
  const linked = await api('POST', `/admin/catalog/presentations/${first.body.id}/barcodes`, token, { code, symbology: 'other' });
  expect(linked.status).toBe(201);
  expect((await api('POST', `/admin/catalog/presentations/${second.body.id}/barcodes`, token, { code, symbology: 'other' }))).toMatchObject({ status: 409, body: { current: { productId: product.body.id, presentationId: first.body.id, presentationDescription: 'First' } } });
  expect((await api('PATCH', `/admin/catalog/barcodes/${linked.body.id}`, token, { code: `${code}-edited`, symbology: 'other' })).status).toBe(200);
  expect((await api('PATCH', `/admin/catalog/barcodes/${linked.body.id}`, token, { active: false })).body).toMatchObject({ id: linked.body.id, active: false });
  const detail = await api('GET', `/admin/catalog/products/${product.body.id}`, token);
  expect(detail.body.presentations.find((p: any) => p.id === first.body.id)).toMatchObject({ hasBarcode: false });
});

test('[API-CAT-ADMIN-PRESENTATIONS-AC03] looks up an active barcode with product and presentation details', async () => {
  const token = await admin();
  const product = await api('POST', '/admin/catalog/products', token, { name: unique('Lookup product'), categoryId: null, baseUnit: 'ml', controlMode: 'bulk', storageType: 'dry', minStock: null });
  const presentation = await api('POST', '/admin/catalog/presentations', token, { productId: product.body.id, description: 'Lookup unit', kind: 'unit', defaultContent: 330 });
  const code = `lookup-${Date.now()}`;
  await api('POST', `/admin/catalog/presentations/${presentation.body.id}/barcodes`, token, { code, symbology: 'other' });
  const found = await api('GET', `/admin/catalog/barcodes/${code}`, token);
  expect(found.status).toBe(200);
  expect(found.body).toMatchObject({ code, active: true, product: { id: product.body.id }, presentation: { id: presentation.body.id, description: 'Lookup unit' } });
  expect((await api('GET', '/admin/catalog/barcodes/unknown-code', token)).status).toBe(404);
});

test('[API-CAT-ADMIN-PRESENTATIONS-AC04] protects presentation and barcode routes from missing, non-admin and expired authentication', async () => {
  expect((await api('GET', '/admin/catalog/barcodes/nope')).status).toBe(401);
  const outsider = await createUser();
  expect((await api('GET', '/admin/catalog/barcodes/nope', await login(outsider.email))).status).toBe(403);
  expect((await api('GET', '/admin/catalog/barcodes/nope', 'Bearer expired.invalid.token')).status).toBe(401);
});
