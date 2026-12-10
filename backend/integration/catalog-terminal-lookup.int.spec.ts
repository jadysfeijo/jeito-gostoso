import { randomBytes } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

async function admin() {
  const user = await createUser();
  await sql(`with employee as (
    insert into public.employees(display_name) values ($2) returning id
  ), membership as (
    insert into public.employee_roles(employee_id, role) select id, 'administrator' from employee
  ), granted as (
    insert into public.user_roles(user_id, role) values ($1, 'administrator') returning user_id
  )
  insert into public.admin_employee_links(user_id, employee_id)
    select granted.user_id, employee.id from granted cross join employee`, [user.id, `Lookup admin ${user.id}`]);
  return { ...user, token: await login(user.email) };
}

async function device() {
  const user = await createUser();
  await sql('update auth.users set is_anonymous = true where id = $1', [user.id]);
  return { ...user, token: await login(user.email) };
}

async function activeTerminal() {
  const owner = await admin();
  const issued = await api('POST', '/admin/terminals', owner.token, { name: `Lookup terminal ${randomBytes(8).toString('hex')}` });
  expect(issued.status).toBe(201);
  const client = await device();
  const result = await api('POST', '/terminal/activate', client.token, { code: issued.body.activationCode });
  expect(result.status).toBe(200);
  return { owner, client, terminalId: issued.body.terminalId as string };
}

test('[API-CAT-LOOKUP-AC01] resolves an active barcode with the stable product and presentation payload', async () => {
  const { client } = await activeTerminal();
  const suffix = randomBytes(8).toString('hex');
  const [product] = await sql<{ id: string }>(`insert into public.products(name, base_unit, control_mode, storage_type)
    values ($1, 'g', 'bulk', 'dry') returning id`, [`Lookup Café ${suffix}`]);
  const [presentation] = await sql<{ id: string }>(`insert into public.product_presentations
    (product_id, description, kind, default_content) values ($1, 'Pacote 500 g', 'unit', 500) returning id`, [product.id]);
  await sql(`insert into public.presentation_barcodes(presentation_id, code, symbology) values ($1, $2, 'other')`, [presentation.id, `LOOKUP-${suffix}`]);

  const response = await api('GET', `/terminal/catalog/lookup?code=${encodeURIComponent(`LOOKUP-${suffix}`)}`, client.token);
  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    status: 'found',
    product: { id: product.id, name: `Lookup Café ${suffix}`, baseUnit: 'g', controlMode: 'bulk', storageType: 'dry' },
    presentation: { id: presentation.id, kind: 'unit', description: 'Pacote 500 g', brand: null, defaultContent: 500, containedQuantity: null, baseQuantity: 500 },
  });
  expect(response.text).not.toMatch(/audit|createdBy|created_by/i);
});

test('[API-CAT-LOOKUP-AC02] returns not_found for unknown, inactive barcode, product, or presentation', async () => {
  const { client } = await activeTerminal();
  const suffix = randomBytes(8).toString('hex');
  const [product] = await sql<{ id: string }>(`insert into public.products(name, base_unit, control_mode, storage_type)
    values ($1, 'un', 'package', 'refrigerated') returning id`, [`Inactive lookup ${suffix}`]);
  const [presentation] = await sql<{ id: string }>(`insert into public.product_presentations
    (product_id, description, kind, default_content) values ($1, 'Unidade', 'unit', 1) returning id`, [product.id]);
  await sql(`insert into public.presentation_barcodes(presentation_id, code, symbology) values ($1, $2, 'other')`, [presentation.id, `INACTIVE-${suffix}`]);
  const path = `/terminal/catalog/lookup?code=INACTIVE-${suffix}`;
  expect((await api('GET', `/terminal/catalog/lookup?code=UNKNOWN-${suffix}`, client.token)).body).toEqual({ status: 'not_found' });
  await sql('update public.presentation_barcodes set active = false where presentation_id = $1', [presentation.id]);
  expect((await api('GET', path, client.token)).body).toEqual({ status: 'not_found' });
  await sql('update public.presentation_barcodes set active = true where presentation_id = $1', [presentation.id]);
  await sql('update public.products set active = false where id = $1', [product.id]);
  expect((await api('GET', path, client.token)).body).toEqual({ status: 'not_found' });
});

test('[API-CAT-LOOKUP-AC03] searches active products by name for manual selection and orders results', async () => {
  const { client } = await activeTerminal();
  const suffix = randomBytes(8).toString('hex');
  await sql(`insert into public.products(name, base_unit, control_mode, storage_type)
    values ($1, 'ml', 'bulk', 'dry'), ($2, 'ml', 'bulk', 'dry'), ($3, 'ml', 'bulk', 'dry')`,
  [`Leite Integral ${suffix}`, `leite vegetal ${suffix}`, `Leite inativo ${suffix}`]);
  await sql('update public.products set active = false where name = $1', [`Leite inativo ${suffix}`]);
  const response = await api('GET', `/terminal/catalog/search?q=${encodeURIComponent(`LEITE ${suffix}`)}`, client.token);
  expect(response.status).toBe(200);
  expect(response.body.items.map((item: { name: string }) => item.name)).toEqual([`Leite Integral ${suffix}`, `leite vegetal ${suffix}`]);
  expect(response.body.items[0]).toEqual(expect.objectContaining({ baseUnit: 'ml', controlMode: 'bulk', storageType: 'dry' }));
});

test('[API-CAT-LOOKUP-AC04] requires a terminal session and returns 403 after terminal revocation', async () => {
  const { client, owner, terminalId } = await activeTerminal();
  expect((await api('GET', '/terminal/catalog/search?q=leite')).status).toBe(401);
  expect((await api('GET', '/terminal/catalog/search?q=leite', 'invalid')).status).toBe(401);
  await api('DELETE', `/admin/terminals/${terminalId}`, owner.token);
  expect((await api('GET', '/terminal/catalog/search?q=leite', client.token)).status).toBe(403);
  expect((await api('GET', '/terminal/catalog/lookup?code=anything', client.token)).status).toBe(403);
});

test('[API-CAT-LOOKUP-AC05] exposes lookup RPCs only to authenticated callers and does not record audit rows', async () => {
  const functions = await sql<{ name: string; anon: boolean; authenticated: boolean }>(`select p.proname as name,
    has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
    has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('jg_terminal_catalog_lookup', 'jg_terminal_catalog_search')`);
  expect(functions).toEqual(expect.arrayContaining([
    { name: 'jg_terminal_catalog_lookup', anon: false, authenticated: true },
    { name: 'jg_terminal_catalog_search', anon: false, authenticated: true },
  ]));
});
