import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

// QA-M2-E2E: Module 2 journey against the real backend and a disposable Supabase (Integration CI).
const pin = '0042';
const unique = (prefix: string) => `${prefix} ${randomUUID()}`;

function withCheckDigit(body: string) {
  let total = 0;
  for (let i = body.length - 1, weight = 3; i >= 0; i -= 1, weight = weight === 3 ? 1 : 3) total += Number(body[i]) * weight;
  return body + String((10 - (total % 10)) % 10);
}
const randomDigits = (n: number) => Array.from(randomBytes(n), b => String(b % 10)).join('');
const ean13 = () => withCheckDigit('789' + randomDigits(9));
const gtin14 = () => withCheckDigit('1789' + randomDigits(9));

async function administrator() {
  const user = await createUser();
  const [{ id: employeeId }] = await sql<{ id: string }>(`with e as (
    insert into public.employees(display_name) values ($2) returning id
  ), er as (
    insert into public.employee_roles(employee_id, role) select id, 'administrator' from e
  ), ur as (
    insert into public.user_roles(user_id, role) values ($1, 'administrator')
  )
  insert into public.admin_employee_links(user_id, employee_id) select $1, id from e returning employee_id as id`,
  [user.id, `M2 E2E admin ${user.id}`]);
  return { userId: user.id as string, employeeId, token: await login(user.email) };
}

async function activeTerminal(adminToken: string) {
  const issued = await api('POST', '/admin/terminals', adminToken, { name: unique('M2 E2E terminal') });
  expect(issued.status).toBe(201);
  const device = await createUser();
  await sql('update auth.users set is_anonymous = true where id = $1', [device.id]);
  const token = await login(device.email);
  expect((await api('POST', '/terminal/activate', token, { code: issued.body.activationCode })).status).toBe(200);
  return { token, terminalId: issued.body.terminalId as string };
}

// Integration CI gives the backend PIN_PEPPER_V1=$IT_PIN_PEPPER; the test process only sees IT_PIN_PEPPER.
async function employee(role: 'stock_manager' | 'operator') {
  const id = randomUUID();
  const salt = randomBytes(16);
  const digest = pbkdf2Sync(pin + (process.env.PIN_PEPPER_V1 || process.env.IT_PIN_PEPPER || 'integration-pepper'), salt, 600000, 32, 'sha256');
  await sql('insert into public.employees(id, display_name) values ($1, $2)', [id, `M2 E2E ${role} ${id}`]);
  await sql('insert into public.employee_roles(employee_id, role) values ($1, $2)', [id, role]);
  await sql(`insert into jg_private.employee_credentials(employee_id, encoded_hash, algorithm, parameters, pepper_version, credential_version)
      values ($1, $2, 'pbkdf2-sha256', '{"iterations":600000}', 1, 1)`,
  [id, `pbkdf2-sha256$600000$${salt.toString('base64')}$${digest.toString('base64')}`]);
  return id;
}

async function bulkCatalog(token: string) {
  const category = await api('POST', '/admin/catalog/categories', token, { name: unique('M2 E2E category') });
  const brand = await api('POST', '/admin/catalog/brands', token, { name: unique('M2 E2E brand') });
  expect([category.status, brand.status]).toEqual([201, 201]);
  const product = await api('POST', '/admin/catalog/products', token, {
    name: unique('M2 E2E café'), categoryId: category.body.id, baseUnit: 'g', controlMode: 'bulk', storageType: 'dry', minStock: null,
  });
  expect(product.status).toBe(201);
  const unit = await api('POST', '/admin/catalog/presentations', token, {
    productId: product.body.id, brandId: brand.body.id, description: 'Pacote 200 g', kind: 'unit', defaultContent: 200,
  });
  expect(unit.status).toBe(201);
  expect(unit.body).toMatchObject({ hasBarcode: false, baseQuantity: 200 });
  const box = await api('POST', '/admin/catalog/presentations', token, {
    productId: product.body.id, brandId: brand.body.id, description: 'Caixa 27', kind: 'pack', containedPresentationId: unit.body.id, containedQuantity: 27,
  });
  expect(box.status).toBe(201);
  expect(box.body).toMatchObject({ hasBarcode: false, baseQuantity: 5400 });
  return { categoryId: category.body.id as string, brandId: brand.body.id as string, productId: product.body.id as string,
    unitId: unit.body.id as string, boxId: box.body.id as string };
}

async function prepareBarcodeLink(token: string, presentationId: string, code: string) {
  return api('POST', '/terminal/operations/prepare', token, {
    type: 'jg_catalog_link_barcode', idempotencyKey: randomUUID(),
    command: { kind: 'catalog_link_barcode', v: 1, code, symbology: 'ean13', presentationId },
  });
}

test('[QA-M2-E2E-AC01] admin creates category, brand and a BULK product with 200 g unit and 27-unit box; terminal lookup by EAN and GTIN returns 200 g and 5400 g', async () => {
  const admin = await administrator();
  const terminal = await activeTerminal(admin.token);
  const catalog = await bulkCatalog(admin.token);
  const unitCode = ean13();
  const boxCode = gtin14();
  expect((await api('POST', `/admin/catalog/presentations/${catalog.unitId}/barcodes`, admin.token, { code: unitCode, symbology: 'ean13' })).status).toBe(201);
  expect((await api('POST', `/admin/catalog/presentations/${catalog.boxId}/barcodes`, admin.token, { code: boxCode, symbology: 'gtin14' })).status).toBe(201);

  const unit = await api('GET', `/terminal/catalog/lookup?code=${unitCode}`, terminal.token);
  expect(unit.status).toBe(200);
  expect(unit.body).toMatchObject({
    status: 'found',
    product: { id: catalog.productId, baseUnit: 'g', controlMode: 'bulk' },
    presentation: { id: catalog.unitId, kind: 'unit', defaultContent: 200, baseQuantity: 200 },
  });
  const box = await api('GET', `/terminal/catalog/lookup?code=${boxCode}`, terminal.token);
  expect(box.status).toBe(200);
  expect(box.body).toMatchObject({
    status: 'found',
    product: { id: catalog.productId, baseUnit: 'g', controlMode: 'bulk' },
    presentation: { id: catalog.boxId, kind: 'pack', containedQuantity: 27, baseQuantity: 5400 },
  });

  // Negative cases: a wrong check digit is refused and an unknown code is not found.
  const wrong = unitCode.slice(0, 12) + String((Number(unitCode[12]) + 1) % 10);
  expect((await api('POST', `/admin/catalog/presentations/${catalog.unitId}/barcodes`, admin.token, { code: wrong, symbology: 'ean13' })).status).toBe(400);
  expect((await api('GET', `/terminal/catalog/lookup?code=${ean13()}`, terminal.token)).body).toEqual({ status: 'not_found' });
});

test('[QA-M2-E2E-AC02] BULK and PACKAGE presentations start without a barcode, then an administrator and stock manager can link one later', async () => {
  const admin = await administrator();
  const terminal = await activeTerminal(admin.token);
  const manager = await employee('stock_manager');
  const bulk = await bulkCatalog(admin.token);
  const packaged = await api('POST', '/admin/catalog/products', admin.token, {
    name: unique('M2 E2E package'), categoryId: null, baseUnit: 'un', controlMode: 'package', storageType: 'dry', minStock: null,
  });
  expect(packaged.status).toBe(201);
  const packageUnit = await api('POST', '/admin/catalog/presentations', admin.token, {
    productId: packaged.body.id, description: 'Pacote sem código', kind: 'unit', defaultContent: 1,
  });
  expect(packageUnit.body).toMatchObject({ hasBarcode: false, baseQuantity: 1 });
  expect((await api('GET', `/admin/catalog/products/${bulk.productId}`, admin.token)).body.presentations)
    .toEqual(expect.arrayContaining([expect.objectContaining({ id: bulk.unitId, hasBarcode: false })]));

  const adminCode = ean13();
  expect((await api('POST', `/admin/catalog/presentations/${bulk.unitId}/barcodes`, admin.token,
    { code: adminCode, symbology: 'ean13' })).status).toBe(201);
  const managerCode = ean13();
  const prepared = await prepareBarcodeLink(terminal.token, packageUnit.body.id, managerCode);
  expect(prepared.status).toBe(200);
  expect((await api('POST', '/terminal/operations/confirm', terminal.token,
    { operationId: prepared.body.operationId, employeeId: manager, pin })).body).toEqual({ ok: true, operationId: prepared.body.operationId });
  expect(await sql('select code, created_by_employee, terminal_id from public.presentation_barcodes where code = any($1::text[])',
    [[adminCode, managerCode]])).toEqual(expect.arrayContaining([
    { code: adminCode, created_by_employee: null, terminal_id: null },
    { code: managerCode, created_by_employee: manager, terminal_id: terminal.terminalId },
  ]));
});

test('[QA-M2-E2E-AC03] an unknown terminal code is not found, a stock manager can link it, and an operator cannot', async () => {
  const admin = await administrator();
  const terminal = await activeTerminal(admin.token);
  const manager = await employee('stock_manager');
  const operator = await employee('operator');
  const catalog = await bulkCatalog(admin.token);
  const managerCode = ean13();
  expect((await api('GET', `/terminal/catalog/lookup?code=${managerCode}`, terminal.token)).body).toEqual({ status: 'not_found' });

  const managerOperation = await prepareBarcodeLink(terminal.token, catalog.unitId, managerCode);
  expect((await api('POST', '/terminal/operations/confirm', terminal.token,
    { operationId: managerOperation.body.operationId, employeeId: manager, pin })).body).toEqual({ ok: true, operationId: managerOperation.body.operationId });
  expect((await api('GET', `/terminal/catalog/lookup?code=${managerCode}`, terminal.token)).body)
    .toMatchObject({ status: 'found', presentation: { id: catalog.unitId, baseQuantity: 200 } });

  const deniedCode = ean13();
  const operatorOperation = await prepareBarcodeLink(terminal.token, catalog.boxId, deniedCode);
  expect((await api('POST', '/terminal/operations/confirm', terminal.token,
    { operationId: operatorOperation.body.operationId, employeeId: operator, pin })).body).toEqual({ ok: false, reason: 'denied' });
  expect(await sql('select count(*)::int as count from public.presentation_barcodes where code = $1', [deniedCode]))
    .toEqual([{ count: 0 }]);
});

test('[QA-M2-E2E-AC04] a duplicate barcode is refused and product and presentation conversions stay immutable after their lock', async () => {
  const admin = await administrator();
  const catalog = await bulkCatalog(admin.token);
  const code = ean13();
  expect((await api('POST', `/admin/catalog/presentations/${catalog.unitId}/barcodes`, admin.token,
    { code, symbology: 'ean13' })).status).toBe(201);
  expect((await api('POST', `/admin/catalog/presentations/${catalog.boxId}/barcodes`, admin.token,
    { code, symbology: 'ean13' }))).toMatchObject({ status: 409, body: { current: { presentationId: catalog.unitId } } });

  await sql('update public.product_presentations set conversion_locked_at = now() where id = $1', [catalog.unitId]);
  expect((await api('PATCH', `/admin/catalog/presentations/${catalog.unitId}`, admin.token, { defaultContent: 250 })).status).toBe(409);
  expect((await api('PATCH', `/admin/catalog/products/${catalog.productId}`, admin.token, { baseUnit: 'ml' })).status).toBe(409);
  expect((await api('PATCH', `/admin/catalog/products/${catalog.productId}`, admin.token, { controlMode: 'package' })).status).toBe(409);
  expect(await sql('select base_unit, control_mode from public.products where id = $1', [catalog.productId]))
    .toEqual([{ base_unit: 'g', control_mode: 'bulk' }]);
  expect(await sql('select default_content::integer as default_content from public.product_presentations where id = $1', [catalog.unitId]))
    .toEqual([{ default_content: 200 }]);
});

test('[QA-M2-E2E-AC05] every catalog write records its responsible actor: the administrator for admin writes, the employee and terminal for terminal writes', async () => {
  const admin = await administrator();
  const terminal = await activeTerminal(admin.token);
  const manager = await employee('stock_manager');
  const operator = await employee('operator');
  const catalog = await bulkCatalog(admin.token);
  const adminCode = ean13();
  const linked = await api('POST', `/admin/catalog/presentations/${catalog.unitId}/barcodes`, admin.token, { code: adminCode, symbology: 'ean13' });
  expect(linked.status).toBe(201);

  // Administrative writes: one audit row per write, attributed to the administrator, with correlation and before/after.
  const adminEvents = await sql<{ event_type: string; admin_user_id: string | null; employee_id: string | null; terminal_id: string | null; correlation_id: string; entity_id: string; has_before: boolean; has_after: boolean }>(
    `select event_type, admin_user_id, employee_id, terminal_id, correlation_id, details->>'entity_id' as entity_id,
       (details ? 'before') as has_before, jsonb_typeof(details->'after') = 'object' as has_after
     from public.audit_events where details->>'entity_id' = any($1::text[]) order by id`,
    [[catalog.categoryId, catalog.brandId, catalog.productId, catalog.unitId, catalog.boxId, linked.body.id]]);
  expect(adminEvents.map(e => e.entity_id).sort()).toEqual(
    [catalog.categoryId, catalog.brandId, catalog.productId, catalog.unitId, catalog.boxId, linked.body.id].sort());
  for (const event of adminEvents) {
    expect(event).toMatchObject({ admin_user_id: admin.userId, employee_id: null, terminal_id: null, has_before: true, has_after: true });
    expect(event.correlation_id).toMatch(/^[0-9a-f-]{36}$/);
  }

  // Terminal write: the manager links a code with PIN; the audit row names the employee and the terminal.
  const terminalCode = ean13();
  const denied = await prepareBarcodeLink(terminal.token, catalog.boxId, terminalCode);
  expect((await api('POST', '/terminal/operations/confirm', terminal.token, { operationId: denied.body.operationId, employeeId: operator, pin })).body)
    .toEqual({ ok: false, reason: 'denied' });
  const prepared = await prepareBarcodeLink(terminal.token, catalog.boxId, terminalCode);
  expect(prepared.status).toBe(200);
  expect((await api('POST', '/terminal/operations/confirm', terminal.token, { operationId: prepared.body.operationId, employeeId: manager, pin })).body)
    .toEqual({ ok: true, operationId: prepared.body.operationId });
  const terminalEvents = await sql(`select event_type, employee_id, terminal_id, admin_user_id, operation_id, details->>'code' as code
     from public.audit_events where details->>'code' = $1`, [terminalCode]);
  expect(terminalEvents).toEqual([{
    event_type: 'catalog_barcode_linked', employee_id: manager, terminal_id: terminal.terminalId, admin_user_id: null,
    operation_id: prepared.body.operationId, code: terminalCode,
  }]);
  // The denied operator attempt wrote nothing to the catalog.
  expect(await sql('select count(*)::int as count from public.presentation_barcodes where code = $1 and active', [terminalCode])).toEqual([{ count: 1 }]);
});
