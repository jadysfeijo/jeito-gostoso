import { randomUUID } from 'node:crypto';
import { createUser, login, sql } from './fixture';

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

const catalogRpcNames = new Set([
  'jg_admin_create_category', 'jg_admin_edit_category', 'jg_admin_set_category_active',
  'jg_admin_create_brand', 'jg_admin_edit_brand', 'jg_admin_set_brand_active',
  'jg_admin_create_product', 'jg_admin_edit_product', 'jg_admin_set_product_active',
  'jg_admin_create_presentation', 'jg_admin_edit_presentation', 'jg_admin_set_presentation_active',
  'jg_admin_create_barcode', 'jg_admin_edit_barcode', 'jg_admin_set_barcode_active',
]);

type RpcResult = { body: any; code?: string };

/** A valid, per-test EAN-13 avoids collisions between independently-run tests. */
function ean13(): string {
  const payload = Array.from(randomUUID().replaceAll('-', '').slice(0, 12), (char) =>
    String(char.charCodeAt(0) % 10),
  ).join('');
  const total = Array.from(payload, (digit, index) =>
    Number(digit) * (index % 2 === 0 ? 1 : 3),
  ).reduce((sum, value) => sum + value, 0);
  return payload + ((10 - total % 10) % 10);
}

/**
 * `api()` targets the Nest application in integration CI. Catalog RPCs are
 * PostgREST/database entry points, so run them with the same JWT claims
 * against the disposable database instead of accidentally requesting a Nest
 * route at /rest/v1/rpc/....
 */
async function rpc(name: string, token: string, body: Record<string, unknown>): Promise<RpcResult> {
  if (!catalogRpcNames.has(name)) throw new Error(`Unexpected catalog RPC ${name}`);
  const claims = token ? Buffer.from(token.split('.')[1], 'base64url').toString('utf8') : '{}';
  const entries = Object.entries(body);
  const callArgs = entries.map(([key], index) => `${key} => $${index + 2}`).join(', ');
  try {
    const rows = await sql<{ result: any }>(`
      with caller as materialized (
        select set_config('request.jwt.claims', $1, true)
      )
      select public.${name}(${callArgs}) as result from caller
    `, [claims, ...entries.map(([, value]) => value)]);
    return { body: rows[0].result };
  } catch (error: any) {
    return { body: null, code: error.code };
  }
}

test('[DB-CAT-RPC-ADMIN-AC01] every administrative catalog RPC requires an administrator', async () => {
  const outsider = await createUser();
  const token = await login(outsider.email);
  const body = { p_name: `Denied ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() };
  expect((await rpc('jg_admin_create_category', token, body)).code).toBe('42501');
  expect((await rpc('jg_admin_create_category', '', body)).code).toBe('42501');
  const grants = await sql<{ role: string; allowed: boolean }>(`
    select role, has_function_privilege(role, 'public.jg_admin_create_category(text,uuid,uuid)', 'EXECUTE') as allowed
      from unnest(array['anon', 'service_role']) as role
  `);
  expect(grants).toEqual([{ role: 'anon', allowed: false }, { role: 'service_role', allowed: false }]);
});

test('[DB-CAT-RPC-ADMIN-AC02] creates, edits, deactivates and reactivates all catalog entity types without requiring a barcode', async () => {
  const owner = await admin();
  const category = await rpc('jg_admin_create_category', owner.token, { p_name: `Categoria ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  const brand = await rpc('jg_admin_create_brand', owner.token, { p_name: `Marca ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  expect(category.code).toBeUndefined(); expect(brand.code).toBeUndefined();
  expect((await rpc('jg_admin_edit_category', owner.token, { p_category_id: category.body.id, p_name: `Categoria editada ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).code).toBeUndefined();
  expect((await rpc('jg_admin_edit_brand', owner.token, { p_brand_id: brand.body.id, p_name: `Marca editada ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).code).toBeUndefined();
  const product = await rpc('jg_admin_create_product', owner.token, {
    p_name: `Produto ${randomUUID()}`, p_category_id: category.body.id, p_base_unit: 'un', p_control_mode: 'package', p_storage_type: 'dry', p_min_stock: null,
    p_idempotency_key: randomUUID(), p_correlation_id: randomUUID(),
  });
  expect(product.code).toBeUndefined();
  const presentation = await rpc('jg_admin_create_presentation', owner.token, {
    p_product_id: product.body.id, p_brand_id: brand.body.id, p_description: 'unidade sem código', p_kind: 'unit', p_default_content: 1,
    p_contained_presentation_id: null, p_contained_quantity: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID(),
  });
  expect(presentation.code).toBeUndefined();
  expect((await rpc('jg_admin_edit_presentation', owner.token, {
    p_presentation_id: presentation.body.id, p_brand_id: brand.body.id, p_description: 'unidade editada sem código', p_default_content: 1,
    p_contained_presentation_id: null, p_contained_quantity: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID(),
  })).code).toBeUndefined();
  const edit = await rpc('jg_admin_edit_product', owner.token, {
    p_product_id: product.body.id, p_name: `Produto editado ${randomUUID()}`, p_category_id: category.body.id, p_base_unit: 'un', p_control_mode: 'package', p_storage_type: 'dry', p_min_stock: 2,
    p_idempotency_key: randomUUID(), p_correlation_id: randomUUID(),
  });
  expect(edit.code).toBeUndefined();
  for (const [name, id] of [['jg_admin_set_category_active', category.body.id], ['jg_admin_set_brand_active', brand.body.id], ['jg_admin_set_product_active', product.body.id], ['jg_admin_set_presentation_active', presentation.body.id]] as const) {
    const args = { p_active: false, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID(), ...(name.includes('category') ? { p_category_id: id } : name.includes('brand') ? { p_brand_id: id } : name.includes('product') ? { p_product_id: id } : { p_presentation_id: id }) };
    expect((await rpc(name, owner.token, args)).code).toBeUndefined();
    const again = { ...args, p_active: true, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() };
    expect((await rpc(name, owner.token, again)).code).toBeUndefined();
  }
});

test('[DB-CAT-RPC-ADMIN-AC03] [DB-CAT-RPC-ADMIN-AC06] validates barcode symbologies, duplicate active codes and cross-product packs', async () => {
  const owner = await admin();
  const p = await rpc('jg_admin_create_product', owner.token, { p_name: `Barcode ${randomUUID()}`, p_category_id: null, p_base_unit: 'g', p_control_mode: 'bulk', p_storage_type: 'dry', p_min_stock: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  const other = await rpc('jg_admin_create_product', owner.token, { p_name: `Other ${randomUUID()}`, p_category_id: null, p_base_unit: 'g', p_control_mode: 'bulk', p_storage_type: 'dry', p_min_stock: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  const unit = await rpc('jg_admin_create_presentation', owner.token, { p_product_id: p.body.id, p_brand_id: null, p_description: 'unit', p_kind: 'unit', p_default_content: 100, p_contained_presentation_id: null, p_contained_quantity: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  const otherUnit = await rpc('jg_admin_create_presentation', owner.token, { p_product_id: other.body.id, p_brand_id: null, p_description: 'unit', p_kind: 'unit', p_default_content: 100, p_contained_presentation_id: null, p_contained_quantity: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  const pack = await rpc('jg_admin_create_presentation', owner.token, { p_product_id: p.body.id, p_brand_id: null, p_description: 'cross product pack', p_kind: 'pack', p_default_content: null, p_contained_presentation_id: otherUnit.body.id, p_contained_quantity: 2, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  expect(['23503', '23514']).toContain(pack.code);
  const code = ean13();
  const barcode = await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code: code, p_symbology: 'ean13', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  expect(barcode.code).toBeUndefined();
  expect((await rpc('jg_admin_edit_barcode', owner.token, { p_barcode_id: barcode.body.id, p_code: code, p_symbology: 'ean13', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).code).toBeUndefined();
  expect((await rpc('jg_admin_set_barcode_active', owner.token, { p_barcode_id: barcode.body.id, p_active: false, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).code).toBeUndefined();
  expect((await rpc('jg_admin_set_barcode_active', owner.token, { p_barcode_id: barcode.body.id, p_active: true, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).code).toBeUndefined();
  expect((await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code: code, p_symbology: 'ean13', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).code).toBe('23505');
  expect((await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code: '4006381333932', p_symbology: 'ean13', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).code).toBe('22023');
  for (const [p_code, p_symbology] of [['12345670', 'ean8'], ['036000291452', 'upca'], ['00012345678905', 'gtin14']] as const) {
    expect((await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code, p_symbology, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).code).toBeUndefined();
  }
  expect((await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code: 'anything-nonempty', p_symbology: 'other', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).code).toBeUndefined();
});

test('[DB-CAT-RPC-ADMIN-AC04] [DB-CAT-RPC-ADMIN-AC06] rejects conversion edits after lock and records before/after audit with correlation', async () => {
  const owner = await admin();
  const product = await sql<{ id: string }>(`insert into public.products(name, base_unit, control_mode, storage_type) values ($1,'un','bulk','dry') returning id`, [`Locked ${randomUUID()}`]);
  const presentation = await sql<{ id: string }>(`insert into public.product_presentations(product_id,description,kind,default_content,conversion_locked_at) values ($1,'locked','unit',1,now()) returning id`, [product[0].id]);
  const locked = await rpc('jg_admin_edit_presentation', owner.token, { p_presentation_id: presentation[0].id, p_brand_id: null, p_description: 'locked edit', p_default_content: 2, p_contained_presentation_id: null, p_contained_quantity: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() });
  expect(locked.code).toBe('55000');
  const corr = randomUUID(); const created = await rpc('jg_admin_create_category', owner.token, { p_name: `Audited ${randomUUID()}`, p_idempotency_key: randomUUID(), p_correlation_id: corr });
  const audit = await sql<{ details: any; correlation_id: string }>(`select details, correlation_id from public.audit_events where correlation_id=$1`, [corr]);
  expect(audit).toHaveLength(1); expect(audit[0].correlation_id).toBe(corr); expect(audit[0].details.before).toBeNull(); expect(audit[0].details.after.id).toBe(created.body.id);
});

test('[DB-CAT-RPC-ADMIN-AC06] adds suite-level evidence for duplicate barcodes and concurrent idempotency', async () => {
  const owner = await admin();
  const product = await rpc('jg_admin_create_product', owner.token, {
    p_name: `AC06 ${randomUUID()}`, p_category_id: null, p_base_unit: 'un', p_control_mode: 'package', p_storage_type: 'dry', p_min_stock: null,
    p_idempotency_key: randomUUID(), p_correlation_id: randomUUID(),
  });
  const unit = await rpc('jg_admin_create_presentation', owner.token, {
    p_product_id: product.body.id, p_brand_id: null, p_description: 'unit', p_kind: 'unit', p_default_content: 1,
    p_contained_presentation_id: null, p_contained_quantity: null, p_idempotency_key: randomUUID(), p_correlation_id: randomUUID(),
  });
  const code = ean13();
  expect((await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code: code, p_symbology: 'ean13', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).code).toBeUndefined();
  expect((await rpc('jg_admin_create_barcode', owner.token, { p_presentation_id: unit.body.id, p_code: code, p_symbology: 'ean13', p_idempotency_key: randomUUID(), p_correlation_id: randomUUID() })).code).toBe('23505');
  const key = randomUUID();
  const body = { p_name: `AC06 replay ${randomUUID()}`, p_idempotency_key: key, p_correlation_id: randomUUID() };
  const replay = await Promise.all([rpc('jg_admin_create_category', owner.token, body), rpc('jg_admin_create_category', owner.token, body)]);
  expect(replay.map((result) => result.body)).toEqual([replay[0].body, replay[0].body]);
});

test('[DB-CAT-RPC-ADMIN-AC05] [DB-CAT-RPC-ADMIN-AC06] replays an idempotent mutation and converges concurrent calls on one result', async () => {
  const owner = await admin(); const key = randomUUID(); const body = { p_name: `Concurrent ${randomUUID()}`, p_idempotency_key: key, p_correlation_id: randomUUID() };
  const results = await Promise.all([rpc('jg_admin_create_category', owner.token, body), rpc('jg_admin_create_category', owner.token, body)]);
  expect(results.every((r) => r.code === undefined)).toBe(true); expect(results[0].body).toEqual(results[1].body);
  expect((await rpc('jg_admin_create_category', owner.token, { ...body, p_correlation_id: randomUUID() })).body).toEqual(results[0].body);
  expect((await sql(`select count(*)::int as count from public.product_categories where id=$1`, [results[0].body.id]))[0].count).toBe(1);
});
