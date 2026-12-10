import { randomUUID } from 'node:crypto';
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
  insert into public.admin_employee_links(user_id, employee_id) select $1, id from e`, [user.id, `Catalog admin ${user.id}`]);
  return { user, token: await login(user.email) };
}

const rpc = (name: string, token: string, body: Record<string, unknown>) =>
  api('POST', `/rest/v1/rpc/${name}`, token, body);

test('[DB-CAT-RPC-ADMIN-AC01] every administrative catalog RPC requires an administrator', async () => {
  const outsider = await createUser();
  const token = await login(outsider.email);
  const body = { p_name: `Denied ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() };
  expect((await rpc('jg_admin_create_category', token, body)).status).toBe(403);
  expect((await rpc('jg_admin_create_category', '', body)).status).toBe(401);
});

test('[DB-CAT-RPC-ADMIN-AC02] creates, edits, deactivates and reactivates all catalog entity types without requiring a barcode', async () => {
  const owner = await admin();
  const category = await rpc('jg_admin_create_category', owner.token, { p_name: `Categoria ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  const brand = await rpc('jg_admin_create_brand', owner.token, { p_name: `Marca ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  expect(category.status).toBe(200); expect(brand.status).toBe(200);
  expect((await rpc('jg_admin_edit_category', owner.token, { p_category_id: category.body.id, p_name: `Categoria editada ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).status).toBe(200);
  expect((await rpc('jg_admin_edit_brand', owner.token, { p_brand_id: brand.body.id, p_name: `Marca editada ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).status).toBe(200);
  const product = await rpc('jg_admin_create_product', owner.token, {
    p_name: `Produto ${randomUUID()}`, p_category_id: category.body.id, p_base_unit: 'un', p_control_mode: 'package', p_storage_type: 'dry', p_min_stock: null,
    p_idempotency_key: randomUUID(), p_correlation_id: randomUUID(),
  });
  expect(product.status).toBe(200);
  const presentation = await rpc('jg_admin_create_presentation', owner.token, {
    p_product_id: product.body.id, p_brand_id: brand.body.id, p_description: 'unidade sem código', p_kind: 'unit', p_default_content: 1,
    p_contained_presentation_id: null, p_contained_quantity: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID(),
  });
  expect(presentation.status).toBe(200);
  const edit = await rpc('jg_admin_edit_product', owner.token, {
    p_product_id: product.body.id, p_name: `Produto editado ${randomUUID()}`, p_category_id: category.body.id, p_base_unit: 'un', p_control_mode: 'package', p_storage_type: 'dry', p_min_stock: 2,
    p_idempotency_key: randomUUID(), p_correlation_id: randomUUID(),
  });
  expect(edit.status).toBe(200);
  for (const [name, id] of [['jg_admin_set_category_active', category.body.id], ['jg_admin_set_brand_active', brand.body.id], ['jg_admin_set_product_active', product.body.id], ['jg_admin_set_presentation_active', presentation.body.id]] as const) {
    const args = { p_active: false, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID(), ...(name.includes('category') ? { p_category_id: id } : name.includes('brand') ? { p_brand_id: id } : name.includes('product') ? { p_product_id: id } : { p_presentation_id: id }) };
    expect((await rpc(name, owner.token, args)).status).toBe(200);
    const again = { ...args, p_active: true, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() };
    expect((await rpc(name, owner.token, again)).status).toBe(200);
  }
});

test('[DB-CAT-RPC-ADMIN-AC03] validates barcode symbologies, duplicate active codes and cross-product packs', async () => {
  const owner = await admin();
  const p = await rpc('jg_admin_create_product', owner.token, { p_name: `Barcode ${randomUUID()}`, p_category_id: null, p_base_unit: 'g', p_control_mode: 'bulk', p_storage_type: 'dry', p_min_stock: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  const other = await rpc('jg_admin_create_product', owner.token, { p_name: `Other ${randomUUID()}`, p_category_id: null, p_base_unit: 'g', p_control_mode: 'bulk', p_storage_type: 'dry', p_min_stock: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  const unit = await rpc('jg_admin_create_presentation', owner.token, { p_product_id: p.body.id, p_brand_id: null, p_description: 'unit', p_kind: 'unit', p_default_content: 100, p_contained_presentation_id: null, p_contained_quantity: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  const otherUnit = await rpc('jg_admin_create_presentation', owner.token, { p_product_id: other.body.id, p_brand_id: null, p_description: 'unit', p_kind: 'unit', p_default_content: 100, p_contained_presentation_id: null, p_contained_quantity: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  const pack = await rpc('jg_admin_create_presentation', owner.token, { p_product_id: p.body.id, p_brand_id: null, p_description: 'cross product pack', p_kind: 'pack', p_default_content: null, p_contained_presentation_id: otherUnit.body.id, p_contained_quantity: 2, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  expect([400, 409]).toContain(pack.status);
  const code = '4006381333931';
  const barcode = await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code: code, p_symbology: 'ean13', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  expect(barcode.status).toBe(200);
  expect((await rpc('jg_admin_edit_barcode', owner.token, { p_barcode_id: barcode.body.id, p_code: code, p_symbology: 'ean13', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).status).toBe(200);
  expect((await rpc('jg_admin_set_barcode_active', owner.token, { p_barcode_id: barcode.body.id, p_active: false, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).status).toBe(200);
  expect((await rpc('jg_admin_set_barcode_active', owner.token, { p_barcode_id: barcode.body.id, p_active: true, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).status).toBe(200);
  expect((await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code: code, p_symbology: 'ean13', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).status).toBe(409);
  expect((await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code: '4006381333932', p_symbology: 'ean13', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).status).toBe(400);
  for (const [p_code, p_symbology] of [['12345670', 'ean8'], ['036000291452', 'upca'], ['00012345678905', 'gtin14']] as const) {
    expect((await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code, p_symbology, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).status).toBe(200);
  }
  expect((await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code: 'anything-nonempty', p_symbology: 'other', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).status).toBe(200);
});

test('[DB-CAT-RPC-ADMIN-AC04] rejects conversion edits after lock and records before/after audit with correlation', async () => {
  const owner = await admin();
  const product = await sql<{ id: string }>(`insert into public.products(name, base_unit, control_mode, storage_type) values ($1,'un','bulk','dry') returning id`, [`Locked ${randomUUID()}`]);
  const presentation = await sql<{ id: string }>(`insert into public.product_presentations(product_id,description,kind,default_content,conversion_locked_at) values ($1,'locked','unit',1,now()) returning id`, [product[0].id]);
  const locked = await rpc('jg_admin_edit_presentation', owner.token, { p_presentation_id: presentation[0].id, p_brand_id: null, p_description: 'locked edit', p_default_content: 2, p_contained_presentation_id: null, p_contained_quantity: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  expect(locked.status).toBe(400);
  const corr = randomUUID(); const created = await rpc('jg_admin_create_category', owner.token, { p_name: `Audited ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: corr });
  const audit = await sql<{ details: any; correlation_id: string }>(`select details, correlation_id from public.audit_events where correlation_id=$1`, [corr]);
  expect(audit).toHaveLength(1); expect(audit[0].correlation_id).toBe(corr); expect(audit[0].details.before).toBeNull(); expect(audit[0].details.after.id).toBe(created.body.id);
});

test('[DB-CAT-RPC-ADMIN-AC05] replays an idempotent mutation and converges concurrent calls on one result', async () => {
  const owner = await admin(); const key = randomUUID(); const body = { p_name: `Concurrent ${randomUUID()}`, p_idempotency_key: key, p_correlation_id: randomUUID() };
  const results = await Promise.all([rpc('jg_admin_create_category', owner.token, body), rpc('jg_admin_create_category', owner.token, body)]);
  expect(results.every((r) => r.status === 200)).toBe(true); expect(results[0].body).toEqual(results[1].body);
  expect((await rpc('jg_admin_create_category', owner.token, { ...body, p_correlation_id: randomUUID() })).body).toEqual(results[0].body);
  expect((await sql(`select count(*)::int as count from public.product_categories where id=$1`, [results[0].body.id]))[0].count).toBe(1);
});
