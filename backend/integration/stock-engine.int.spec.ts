import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

const pin = '0042';
const operations = '/terminal/operations';
let withdrawalDestinationId: string;
type StockReceiptRole = 'operator' | 'stock_manager' | 'administrator';

async function receiptEmployee(role?: StockReceiptRole) {
  const employeeId = randomUUID();
  const salt = randomBytes(16);
  const digest = pbkdf2Sync(pin + (process.env.PIN_PEPPER_V1 || process.env.IT_PIN_PEPPER || 'integration-pepper'), salt, 600000, 32, 'sha256');
  await sql('insert into public.employees(id,display_name) values ($1,$2)', [employeeId, `Stock employee ${employeeId}`]);
  if (role) await sql('insert into public.employee_roles(employee_id,role) values ($1,$2)', [employeeId, role]);
  await sql(`insert into jg_private.employee_credentials(employee_id,encoded_hash,algorithm,parameters,pepper_version,credential_version)
    values ($1,$2,'pbkdf2-sha256','{"iterations":600000}',1,1)`,
  [employeeId, `pbkdf2-sha256$600000$${salt.toString('base64')}$${digest.toString('base64')}`]);
  return employeeId;
}

async function actor(role: StockReceiptRole = 'operator') {
  const owner = await createUser();
  const device = await createUser();
  await sql('update auth.users set is_anonymous = true where id = $1', [device.id]);
  const token = await login(device.email);
  const { session_id: sessionId } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  const terminalId = randomUUID();
  await sql(`with terminal as (
    insert into public.terminals(id,name,auth_user_id,active,created_by,activated_at)
      values ($1,$2,$3,true,$4,now()) returning id,auth_user_id
  ) insert into jg_private.terminal_sessions(session_id,terminal_id,auth_user_id)
    select $5,id,auth_user_id from terminal`,
  [terminalId, `Stock engine ${terminalId}`, device.id, owner.id, sessionId]);
  const employeeId = await receiptEmployee(role);
  return { token, terminalId, sessionId, employeeId };
}

async function stockCatalog(controlMode: 'bulk' | 'package', content = 1, withActiveBarcode = true, storageType = 'dry') {
  const suffix = randomUUID();
  const [product] = await sql<{ id: string }>(`insert into public.products(name,base_unit,control_mode,storage_type)
    values ($1,'g',$2,$3) returning id`, [`Stock product ${suffix}`, controlMode, storageType]);
  const [presentation] = await sql<{ id: string }>(`insert into public.product_presentations(product_id,description,kind,default_content)
    values ($1,$2,'unit',$3) returning id`, [product.id, `Stock presentation ${suffix}`, content]);
  if (controlMode === 'bulk' && withActiveBarcode) {
    await sql(`insert into public.presentation_barcodes(presentation_id,code,symbology)
      values ($1,$2,'other')`, [presentation.id, `stock-${suffix}`]);
  }
  return { productId: product.id, presentationId: presentation.id };
}

async function location(storageType = 'dry') {
  const [row] = await sql<{ id: string }>(`insert into public.storage_locations(name,storage_type)
    values ($1,$2) returning id`, [`Stock location ${randomUUID()}`, storageType]);
  return row.id;
}

async function prepare(token: string, type: string, command: object, idempotencyKey = randomUUID()) {
  const response = await api('POST', operations + '/prepare', token, { type, idempotencyKey, command });
  expect(response.status).toBe(200);
  return response.body.operationId as string;
}

async function confirm(terminal: Awaited<ReturnType<typeof actor>>, operationId: string) {
  return api('POST', operations + '/confirm', terminal.token, { operationId, employeeId: terminal.employeeId, pin });
}

const receipt = (items: object[]) => ({ kind: 'stock_receipt', v: 1, items });
const withdrawal = (items: object[]) => ({ kind: 'stock_withdrawal', v: 1, destinationId: withdrawalDestinationId, items });
const transfer = (toLocationId: string, items: object[]) => ({ kind: 'stock_transfer', v: 1, toLocationId, items });
const correction = (mode: 'discard' | 'adjust_in' | 'adjust_out', reason: string, items: object[], note?: string) => ({
  kind: 'stock_correction', v: 1, mode, reason, ...(note === undefined ? {} : { note }), items,
});

describe('DB-STOCK-ENGINE', () => {
  beforeAll(async () => {
    withdrawalDestinationId = randomUUID();
    await sql('insert into public.withdrawal_destinations(id,name,active) values ($1,$2,true)', [withdrawalDestinationId, `Withdrawal destination ${withdrawalDestinationId}`]);
  });

  test('[DB-STOCK-ENGINE-AC01] exposes only the guarded stock confirmation RPC and private domain entry points', async () => {
    const functions = await sql<{ name: string; anon: boolean; authenticated: boolean; service_role: boolean }>(`
      select p.proname as name,
        has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated,
        has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where (n.nspname='public' and p.proname='jg_execute_stock_operation')
         or (n.nspname='jg_private' and p.proname like 'stock_%')
    `);
    expect(functions.some(row => row.name === 'jg_execute_stock_operation' && !row.anon && !row.authenticated && row.service_role)).toBe(true);
    expect(functions.filter(row => row.name.startsWith('stock_')).every(row => !row.anon && !row.authenticated)).toBe(true);
  });

  test('[DB-STOCK-ENGINE-AC02] keeps the stock write tables protected and movements append-only', async () => {
    const rows = await sql<{ table_name: string; rls: boolean; insert_allowed: boolean; update_allowed: boolean; delete_allowed: boolean }>(`
      select c.relname as table_name, c.relrowsecurity as rls,
        has_table_privilege('authenticated', c.oid, 'INSERT') as insert_allowed,
        has_table_privilege('authenticated', c.oid, 'UPDATE') as update_allowed,
        has_table_privilege('authenticated', c.oid, 'DELETE') as delete_allowed
      from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=any($1::text[])
    `, [['stock_lots', 'stock_packages', 'stock_movements', 'stock_movement_items']]);
    expect(rows).toHaveLength(4);
    expect(rows.every(row => row.rls && !row.insert_allowed && !row.update_allowed && !row.delete_allowed)).toBe(true);
  });

  test('[SEC-OP-STOCK-RECEIPT-AC02] an active operator, stock manager, or administrator confirms the same receipt PIN flow', async () => {
    const catalog = await stockCatalog('bulk', 2);
    const stockLocation = await location();
    for (const role of ['operator', 'stock_manager', 'administrator'] as const) {
      const terminal = await actor(role);
      const operationId = await prepare(terminal.token, 'jg_stock_receipt', receipt([{
        presentationId: catalog.presentationId, unitCount: 1, locationId: stockLocation,
      }]));

      expect((await confirm(terminal, operationId)).body)
        .toMatchObject({ ok: true, operationId, movementId: expect.any(String) });
      expect(await sql(`select e.active, json_agg(r.role order by r.role) as roles, m.employee_id
        from public.employees e
        join public.employee_roles r on r.employee_id=e.id
        join public.stock_movements m on m.operation_id=$2
        where e.id=$1
        group by e.active,m.employee_id`, [terminal.employeeId, operationId]))
        .toEqual([{ active: true, roles: [role], employee_id: terminal.employeeId }]);
    }
  });

  test('[SEC-OP-STOCK-RECEIPT-AC02] an ineligible employee and a revoked receipt session are both denied neutrally', async () => {
    const catalog = await stockCatalog('bulk');
    const stockLocation = await location();
    const terminal = await actor();
    const ineligibleEmployeeId = await receiptEmployee();
    const ineligibleOperation = await prepare(terminal.token, 'jg_stock_receipt', receipt([{
      presentationId: catalog.presentationId, unitCount: 1, locationId: stockLocation,
    }]));
    expect((await api('POST', operations + '/confirm', terminal.token, {
      operationId: ineligibleOperation, employeeId: ineligibleEmployeeId, pin,
    })).body).toEqual({ ok: false, reason: 'denied' });
    expect(await sql('select state from public.operation_requests where id=$1', [ineligibleOperation]))
      .toEqual([{ state: 'prepared' }]);
    expect(await sql('select id from public.stock_movements where operation_id=$1', [ineligibleOperation])).toEqual([]);

    const revokedOperation = await prepare(terminal.token, 'jg_stock_receipt', receipt([{
      presentationId: catalog.presentationId, unitCount: 1, locationId: stockLocation,
    }]));
    await sql('update jg_private.terminal_sessions set revoked_at=now() where session_id=$1', [terminal.sessionId]);
    expect((await confirm(terminal, revokedOperation)).body).toEqual({ ok: false, reason: 'denied' });
    expect(await sql('select state from public.operation_requests where id=$1', [revokedOperation]))
      .toEqual([{ state: 'prepared' }]);
    expect(await sql('select id from public.stock_movements where operation_id=$1', [revokedOperation])).toEqual([]);
  });

  test('[SEC-OP-STOCK-RECEIPT-AC04] conservation mismatch is non-blocking, while the server still rejects an unavailable location', async () => {
    const terminal = await actor();
    const refrigeratedProduct = await stockCatalog('bulk', 3, true, 'refrigerated');
    const dryLocation = await location('dry');
    expect(await sql(`select p.storage_type as recommended, l.storage_type as actual
      from public.products p cross join public.storage_locations l
      where p.id=$1 and l.id=$2`, [refrigeratedProduct.productId, dryLocation]))
      .toEqual([{ recommended: 'refrigerated', actual: 'dry' }]);

    const mismatchedOperation = await prepare(terminal.token, 'jg_stock_receipt', receipt([{
      presentationId: refrigeratedProduct.presentationId, unitCount: 2, locationId: dryLocation,
    }]));
    expect((await confirm(terminal, mismatchedOperation)).body)
      .toMatchObject({ ok: true, operationId: mismatchedOperation, movementId: expect.any(String) });
    expect(await sql(`select quantity,location_id from public.stock_lots
      where product_id=$1 and location_id=$2`, [refrigeratedProduct.productId, dryLocation]))
      .toEqual([{ quantity: '6', location_id: dryLocation }]);

    const unavailableLocationOperation = await prepare(terminal.token, 'jg_stock_receipt', receipt([{
      presentationId: refrigeratedProduct.presentationId, unitCount: 1, locationId: randomUUID(),
    }]));
    expect((await confirm(terminal, unavailableLocationOperation)).body).toEqual({ ok: false, reason: 'unavailable' });
    expect(await sql('select state,result from public.operation_requests where id=$1', [unavailableLocationOperation]))
      .toEqual([{ state: 'prepared', result: null }]);
    expect(await sql('select id from public.stock_movements where operation_id=$1', [unavailableLocationOperation])).toEqual([]);
  });

  test('[SEC-OP-STOCK-WITHDRAWAL-AC01] requires an active destination and permits every active employee role', async () => {
    const catalog = await stockCatalog('bulk');
    const stockLocation = await location();
    await sql('insert into public.stock_lots(product_id,location_id,quantity) values ($1,$2,3)', [catalog.productId, stockLocation]);
    for (const role of ['operator', 'stock_manager', 'administrator'] as const) {
      const terminal = await actor(role);
      const operationId = await prepare(terminal.token, 'jg_stock_withdrawal', withdrawal([{ presentationId: catalog.presentationId, unitCount: 1, locationId: stockLocation }]));
      expect((await confirm(terminal, operationId)).body).toMatchObject({ ok: true, operationId, movementId: expect.any(String) });
      expect(await sql('select destination_id from public.stock_movements where operation_id=$1', [operationId]))
        .toEqual([{ destination_id: withdrawalDestinationId }]);
    }

    const terminal = await actor();
    const missingDestination = await api('POST', operations + '/prepare', terminal.token, {
      type: 'jg_stock_withdrawal', idempotencyKey: randomUUID(), command: { kind: 'stock_withdrawal', v: 1, items: [] },
    });
    expect(missingDestination.status).toBe(400);
    const inactive = randomUUID();
    await sql('insert into public.withdrawal_destinations(id,name,active) values ($1,$2,false)', [inactive, `Inactive destination ${inactive}`]);
    const invalidDestination = await api('POST', operations + '/prepare', terminal.token, {
      type: 'jg_stock_withdrawal', idempotencyKey: randomUUID(), command: { ...withdrawal([{ presentationId: catalog.presentationId, unitCount: 1, locationId: stockLocation }]), destinationId: inactive },
    });
    expect(invalidDestination.status).toBe(200);
    const denied = await confirm(terminal, invalidDestination.body.operationId);
    expect(denied.body).toEqual({ ok: false, reason: 'unavailable' });
    expect(await sql('select id from public.stock_movements where operation_id=$1', [invalidDestination.body.operationId])).toEqual([]);
  });

  test('[DB-STOCK-ENGINE-AC02] BULK receipt requires an active barcode, converts its fixed content exactly, and consolidates by product, location and expiry', async () => {
    const terminal = await actor();
    const withoutBarcode = await stockCatalog('bulk', 3, false);
    const stockLocation = await location();
    const rejected = await prepare(terminal.token, 'jg_stock_receipt', receipt([{
      presentationId: withoutBarcode.presentationId, unitCount: 1, locationId: stockLocation,
    }]));
    expect((await confirm(terminal, rejected)).body).toEqual({ ok: false, reason: 'unavailable' });
    expect(await sql(`select id from public.stock_movements where operation_id=$1`, [rejected])).toEqual([]);

    const catalog = await stockCatalog('bulk', 3);
    const item = { presentationId: catalog.presentationId, unitCount: 7, locationId: stockLocation, expiryDate: '2032-04-05' };
    const first = await prepare(terminal.token, 'jg_stock_receipt', receipt([item]));
    expect((await confirm(terminal, first)).body).toMatchObject({ ok: true, operationId: first, movementId: expect.any(String) });
    const second = await prepare(terminal.token, 'jg_stock_receipt', receipt([{ ...item, unitCount: 2 }]));
    expect((await confirm(terminal, second)).body).toMatchObject({ ok: true, operationId: second, movementId: expect.any(String) });
    expect(await sql(`select quantity,expiry_date::text as expiry_date from public.stock_lots where product_id=$1 and location_id=$2`,
      [catalog.productId, stockLocation])).toEqual([{ quantity: '27', expiry_date: '2032-04-05' }]);
    expect(await sql(`select requested_quantity,applied_quantity,shortfall_quantity from public.stock_movement_items
      where movement_id=(select id from public.stock_movements where operation_id=$1)`, [first]))
      .toEqual([{ requested_quantity: '21', applied_quantity: '21', shortfall_quantity: '0' }]);
  });

  test('[DB-STOCK-ENGINE-AC03] PACKAGE receipt persists and returns every generated JG code', async () => {
    const terminal = await actor();
    const catalog = await stockCatalog('package');
    const stockLocation = await location();
    const operationId = await prepare(terminal.token, 'jg_stock_receipt', receipt([{
      productId: catalog.productId, presentationId: catalog.presentationId, locationId: stockLocation,
      packages: [{ quantity: 350, expiryDate: '2032-05-06' }, { quantity: 475 }],
    }]));
    const confirmed = await confirm(terminal, operationId);
    expect(confirmed.body).toMatchObject({ ok: true, operationId, movementId: expect.any(String), packageCodes: [expect.stringMatching(/^JG-[0-9]{6}$/), expect.stringMatching(/^JG-[0-9]{6}$/)] });
    expect(new Set(confirmed.body.packageCodes).size).toBe(2);
    expect(await sql(`select result->'packageCodes' as codes from public.operation_requests where id=$1`, [operationId]))
      .toEqual([{ codes: confirmed.body.packageCodes }]);
    expect(await sql(`select code,quantity from public.stock_packages where code = any($1::text[]) order by code`, [confirmed.body.packageCodes]))
      .toEqual(expect.arrayContaining(confirmed.body.packageCodes.map((code: string) => expect.objectContaining({ code }))));
  });

  test('[SEC-OP-STOCK-WITHDRAWAL-AC02] BULK withdrawal is FIFO, records a shortfall without negative stock, and serializes concurrent claims on one lot', async () => {
    const terminal = await actor();
    const catalog = await stockCatalog('bulk');
    const stockLocation = await location();
    const lots = await sql<{ id: string }>(`insert into public.stock_lots(product_id,location_id,expiry_date,quantity,received_at)
      values ($1,$2,'2031-01-01',5,'2030-01-01'),($1,$2,'2031-02-01',5,'2030-02-01'),($1,$2,null,4,'2029-01-01') returning id`, [catalog.productId, stockLocation]);
    const first = await prepare(terminal.token, 'jg_stock_withdrawal', withdrawal([{
      presentationId: catalog.presentationId, unitCount: 7, locationId: stockLocation,
    }]));
    expect((await confirm(terminal, first)).body).toMatchObject({ ok: true, operationId: first, movementId: expect.any(String) });
    expect(await sql(`select expiry_date::text as expiry_date,quantity from public.stock_lots where id=any($1::uuid[]) order by expiry_date nulls last`, [lots.map(lot => lot.id)]))
      .toEqual([{ expiry_date: '2031-01-01', quantity: '0' }, { expiry_date: '2031-02-01', quantity: '3' }, { expiry_date: null, quantity: '4' }]);
    const insufficient = await prepare(terminal.token, 'jg_stock_withdrawal', withdrawal([{
      presentationId: catalog.presentationId, unitCount: 10, locationId: stockLocation,
    }]));
    expect((await confirm(terminal, insufficient)).body).toMatchObject({ ok: true, operationId: insufficient, movementId: expect.any(String) });
    expect(await sql(`select requested_quantity,applied_quantity,shortfall_quantity from public.stock_movement_items
      where movement_id=(select id from public.stock_movements where operation_id=$1) order by shortfall_quantity`, [insufficient]))
      .toEqual([
        { requested_quantity: '3', applied_quantity: '3', shortfall_quantity: '0' },
        { requested_quantity: '4', applied_quantity: '4', shortfall_quantity: '0' },
        { requested_quantity: '3', applied_quantity: '0', shortfall_quantity: '3' },
      ]);
    await sql('update public.stock_lots set quantity=10 where id=$1', [lots[0].id]);
    const commands = await Promise.all([0, 1].map(() => prepare(terminal.token, 'jg_stock_withdrawal', withdrawal([{
      presentationId: catalog.presentationId, unitCount: 7, locationId: stockLocation,
    }]))));
    const responses = await Promise.all(commands.map(operationId => confirm(terminal, operationId)));
    expect(responses.map(response => response.body)).toEqual(commands.map(operationId => expect.objectContaining({ ok: true, operationId, movementId: expect.any(String) })));
    expect(await sql(`select quantity from public.stock_lots where id=$1`, [lots[0].id])).toEqual([{ quantity: '0' }]);
    expect(await sql(`select sum(applied_quantity)::text as applied,sum(shortfall_quantity)::text as shortfall
      from public.stock_movement_items where movement_id in (select id from public.stock_movements where operation_id=any($1::uuid[]))`, [commands]))
      .toEqual([{ applied: '10', shortfall: '4' }]);
  });

  test('[SEC-OP-STOCK-TRANSFER-AC01] prepares the closed transfer contract and permits every active employee role', async () => {
    const catalog = await stockCatalog('bulk');
    const source = await location();
    const destination = await location();
    await sql('insert into public.stock_lots(product_id,location_id,quantity) values ($1,$2,10)', [catalog.productId, source]);

    for (const role of ['operator', 'stock_manager', 'administrator'] as const) {
      const terminal = await actor(role);
      const operationId = await prepare(terminal.token, 'jg_stock_transfer', transfer(destination, [{
        presentationId: catalog.presentationId, quantity: 1, fromLocationId: source,
      }]));
      expect((await confirm(terminal, operationId)).body)
        .toMatchObject({ ok: true, operationId, movementId: expect.any(String) });
      expect(await sql(`select kind,destination_id from public.stock_movements where operation_id=$1`, [operationId]))
        .toEqual([{ kind: 'transfer', destination_id: null }]);
    }

    const malformed = await api('POST', operations + '/prepare', (await actor()).token, {
      type: 'jg_stock_transfer', idempotencyKey: randomUUID(),
      command: transfer(destination, [{ presentationId: catalog.presentationId, unitCount: 1, fromLocationId: source }]),
    });
    expect(malformed.status).toBe(400);
  });

  test('[SEC-OP-STOCK-TRANSFER-AC02] moves BULK by FIFO, preserves expiry, records shortfall, and is not consumption', async () => {
    const terminal = await actor();
    const catalog = await stockCatalog('bulk');
    const source = await location();
    const destination = await location();
    const lots = await sql<{ id: string }>(`insert into public.stock_lots(product_id,location_id,expiry_date,quantity,received_at)
      values ($1,$2,'2031-01-01',3,'2030-01-01'),($1,$2,'2031-02-01',2,'2030-02-01') returning id`, [catalog.productId, source]);
    const operationId = await prepare(terminal.token, 'jg_stock_transfer', transfer(destination, [{
      productId: catalog.productId, quantity: 8, fromLocationId: source,
    }]));
    expect((await confirm(terminal, operationId)).body).toMatchObject({ ok: true, operationId, movementId: expect.any(String) });
    expect(await sql(`select expiry_date::text as expiry_date,quantity from public.stock_lots where product_id=$1 order by location_id,expiry_date nulls last`, [catalog.productId]))
      .toEqual(expect.arrayContaining([
        { expiry_date: '2031-01-01', quantity: '0' }, { expiry_date: '2031-02-01', quantity: '0' },
        { expiry_date: '2031-01-01', quantity: '3' }, { expiry_date: '2031-02-01', quantity: '2' },
      ]));
    const movement = await sql<{ kind: string; requested_quantity: string; applied_quantity: string; shortfall_quantity: string; expiry_date: string }>(
      `select m.kind,mi.requested_quantity,mi.applied_quantity,mi.shortfall_quantity,mi.expiry_date::text as expiry_date
       from public.stock_movements m join public.stock_movement_items mi on mi.movement_id=m.id where m.operation_id=$1 order by mi.expiry_date nulls last`, [operationId]);
    expect(movement).toEqual([
      { kind: 'transfer', requested_quantity: '3', applied_quantity: '3', shortfall_quantity: '0', expiry_date: '2031-01-01' },
      { kind: 'transfer', requested_quantity: '2', applied_quantity: '2', shortfall_quantity: '0', expiry_date: '2031-02-01' },
      { kind: 'transfer', requested_quantity: '3', applied_quantity: '0', shortfall_quantity: '3', expiry_date: null },
    ]);
    expect(lots).toHaveLength(2);
  });

  test('[SEC-OP-STOCK-TRANSFER-AC03] rejects same-location and unavailable PACKAGE transfers without partial effects', async () => {
    const terminal = await actor();
    const catalog = await stockCatalog('package');
    const source = await location();
    const other = await location();
    const [pkg] = await sql<{ code: string }>(`insert into public.stock_packages(product_id,location_id,quantity,received_by_employee)
      values ($1,$2,350,$3) returning code`, [catalog.productId, source, terminal.employeeId]);

    const sameLocation = await api('POST', operations + '/prepare', terminal.token, {
      type: 'jg_stock_transfer', idempotencyKey: randomUUID(), command: transfer(source, [{ packageCode: pkg.code }]),
    });
    expect(sameLocation.status).toBe(200);
    expect((await confirm(terminal, sameLocation.body.operationId)).body).toEqual({ ok: false, reason: 'unavailable' });
    expect(await sql('select location_id,status from public.stock_packages where code=$1', [pkg.code]))
      .toEqual([{ location_id: source, status: 'in_stock' }]);

    const moved = await prepare(terminal.token, 'jg_stock_transfer', transfer(other, [{ packageCode: pkg.code }]));
    expect((await confirm(terminal, moved)).body).toMatchObject({ ok: true, operationId: moved, movementId: expect.any(String) });
    const replay = await prepare(terminal.token, 'jg_stock_transfer', transfer(other, [{ packageCode: pkg.code }]));
    expect((await confirm(terminal, replay)).body).toEqual({ ok: false, reason: 'unavailable' });
    expect(await sql('select location_id,status from public.stock_packages where code=$1', [pkg.code]))
      .toEqual([{ location_id: other, status: 'in_stock' }]);
  });

  test('[SEC-OP-STOCK-WITHDRAWAL-AC03] an unavailable PACKAGE rejects a mixed withdrawal without partially consuming another package', async () => {
    const terminal = await actor();
    const catalog = await stockCatalog('package');
    const stockLocation = await location();
    const [available] = await sql<{ code: string }>(`insert into public.stock_packages(product_id,presentation_id,location_id,quantity,received_by_employee)
      values ($1,$2,$3,8,$4) returning code`, [catalog.productId, catalog.presentationId, stockLocation, terminal.employeeId]);
    const unavailable = 'JG-999999';
    const operationId = await prepare(terminal.token, 'jg_stock_withdrawal', withdrawal([{ packageCode: available.code }, { packageCode: unavailable }]));
    expect((await confirm(terminal, operationId)).body).toEqual({ ok: false, reason: 'unavailable' });
    expect(await sql('select status from public.stock_packages where code=$1', [available.code])).toEqual([{ status: 'in_stock' }]);
    expect(await sql('select id from public.stock_movements where operation_id=$1', [operationId])).toEqual([]);
    expect(await sql('select state,result from public.operation_requests where id=$1', [operationId]))
      .toEqual([{ state: 'prepared', result: null }]);
  });

  test('[SEC-OP-STOCK-WITHDRAWAL-AC03] missing and unavailable PACKAGE codes are rejected with their status and last movement; first package movement locks its presentation', async () => {
    const terminal = await actor();
    const catalog = await stockCatalog('package');
    const stockLocation = await location();
    const missingMovement = randomUUID();
    await expect(sql(`select jg_private.stock_package_effect($1,$2::jsonb,'withdrawal')`,
      [missingMovement, JSON.stringify({ packageCode: 'JG-999999' })])).rejects.toThrow('Package unavailable: JG-999999 at not_found last_movement=never');
    const [unavailable] = await sql<{ id: string; code: string }>(`insert into public.stock_packages(product_id,presentation_id,location_id,quantity,status,received_by_employee)
      values ($1,$2,$3,10,'withdrawn',$4) returning id,code`, [catalog.productId, catalog.presentationId, stockLocation, terminal.employeeId]);
    const operation = randomUUID();
    await sql(`insert into public.operation_requests(id,terminal_id,session_id,operation_type,idempotency_key,command,command_hash)
      values ($1,$2,$3,'jg_stock_withdrawal',$1,'{"kind":"stock_withdrawal","v":1,"items":[{}]}',jg_private.command_hash('jg_stock_withdrawal','{"kind":"stock_withdrawal","v":1,"items":[{}]}'))`, [operation, terminal.terminalId, terminal.sessionId]);
    const [movement] = await sql<{ id: string }>(`insert into public.stock_movements(kind,operation_id,employee_id,terminal_id,correlation_id)
      values ('withdrawal',$1,$2,$3,$4) returning id`, [operation, terminal.employeeId, terminal.terminalId, randomUUID()]);
    await sql(`insert into public.stock_movement_items(movement_id,product_id,presentation_id,package_id,requested_quantity,applied_quantity,shortfall_quantity)
      values ($1,$2,$3,$4,10,10,0)`, [movement.id, catalog.productId, catalog.presentationId, unavailable.id]);
    await expect(sql(`select jg_private.stock_package_effect($1,$2::jsonb,'withdrawal')`,
      [randomUUID(), JSON.stringify({ packageCode: unavailable.code })])).rejects.toThrow(new RegExp(`Package unavailable: ${unavailable.code} at withdrawn last_movement=.+`));
    const [available] = await sql<{ code: string }>(`insert into public.stock_packages(product_id,presentation_id,location_id,quantity,received_by_employee)
      values ($1,$2,$3,8,$4) returning code`, [catalog.productId, catalog.presentationId, stockLocation, terminal.employeeId]);
    const lockOperation = await prepare(terminal.token, 'jg_stock_withdrawal', withdrawal([{ packageCode: available.code }]));
    expect((await confirm(terminal, lockOperation)).body).toMatchObject({ ok: true, operationId: lockOperation, movementId: expect.any(String) });
    expect(await sql(`select status from public.stock_packages where code=$1`, [available.code])).toEqual([{ status: 'withdrawn' }]);
    expect(await sql(`select conversion_locked_at is not null as locked from public.product_presentations where id=$1`, [catalog.presentationId]))
      .toEqual([{ locked: true }]);
    const [{ conversion_locked_at: firstLock }] = await sql<{ conversion_locked_at: string }>(
      `select conversion_locked_at from public.product_presentations where id=$1`, [catalog.presentationId]);
    const [again] = await sql<{ code: string }>(`insert into public.stock_packages(product_id,presentation_id,location_id,quantity,received_by_employee)
      values ($1,$2,$3,9,$4) returning code`, [catalog.productId, catalog.presentationId, stockLocation, terminal.employeeId]);
    const preserved = await prepare(terminal.token, 'jg_stock_withdrawal', withdrawal([{ packageCode: again.code }]));
    expect((await confirm(terminal, preserved)).body).toMatchObject({ ok: true, operationId: preserved, movementId: expect.any(String) });
    expect(await sql(`select conversion_locked_at from public.product_presentations where id=$1`, [catalog.presentationId]))
      .toEqual([{ conversion_locked_at: firstLock }]);
  });

  test('[SEC-OP-STOCK-WITHDRAWAL-AC04] failures roll back movement, items and audit; concurrent PACKAGE claims and replays create one effect', async () => {
    const terminal = await actor();
    const bulk = await stockCatalog('bulk');
    const stockLocation = await location();
    const failing = await prepare(terminal.token, 'jg_stock_receipt', receipt([{
      presentationId: bulk.presentationId, unitCount: 2, locationId: stockLocation,
    }]));
    const constraint = `stock_atomic_${failing.replaceAll('-', '')}`;
    await sql(`alter table public.audit_events add constraint ${constraint}
      check (operation_id <> '${failing}' or event_type <> 'stock_movement_committed') not valid`);
    try {
      expect((await confirm(terminal, failing)).body).toEqual({ ok: false, reason: 'unavailable' });
      expect(await sql(`select id from public.stock_movements where operation_id=$1`, [failing])).toEqual([]);
      expect(await sql(`select mi.id from public.stock_movement_items mi join public.stock_movements m on m.id=mi.movement_id
        where m.operation_id=$1`, [failing])).toEqual([]);
      expect(await sql(`select state,result from public.operation_requests where id=$1`, [failing])).toEqual([{ state: 'prepared', result: null }]);
      expect(await sql(`select id from public.audit_events where operation_id=$1 and event_type='stock_movement_committed'`, [failing])).toEqual([]);
    } finally {
      await sql(`alter table public.audit_events drop constraint ${constraint}`);
    }
    const packaged = await stockCatalog('package');
    const [pkg] = await sql<{ code: string }>(`insert into public.stock_packages(product_id,presentation_id,location_id,quantity,received_by_employee)
      values ($1,$2,$3,4,$4) returning code`, [packaged.productId, packaged.presentationId, stockLocation, terminal.employeeId]);
    const competing = await Promise.all([0, 1].map(() => prepare(terminal.token, 'jg_stock_withdrawal', withdrawal([{ packageCode: pkg.code }]))));
    const outcomes = await Promise.all(competing.map(operationId => confirm(terminal, operationId)));
    expect(outcomes.filter(outcome => outcome.body.ok === true)).toHaveLength(1);
    expect(await sql(`select status from public.stock_packages where code=$1`, [pkg.code])).toEqual([{ status: 'withdrawn' }]);
    expect(await sql(`select count(*)::int as count from public.stock_movement_items where package_id=(select id from public.stock_packages where code=$1)`, [pkg.code]))
      .toEqual([{ count: 1 }]);
    const [replayPackage] = await sql<{ code: string }>(`insert into public.stock_packages(product_id,presentation_id,location_id,quantity,received_by_employee)
      values ($1,$2,$3,4,$4) returning code`, [packaged.productId, packaged.presentationId, stockLocation, terminal.employeeId]);
    const replayKey = randomUUID();
    const replayCommand = withdrawal([{ packageCode: replayPackage.code }]);
    const replay = await prepare(terminal.token, 'jg_stock_withdrawal', replayCommand, replayKey);
    expect(await prepare(terminal.token, 'jg_stock_withdrawal', replayCommand, replayKey)).toBe(replay);
    expect((await confirm(terminal, replay)).body).toMatchObject({ ok: true, operationId: replay, movementId: expect.any(String) });
    expect((await confirm(terminal, replay)).body).toEqual({ ok: false, reason: 'denied' });
    expect(await sql(`select count(*)::int as count from public.stock_movements where operation_id=$1`, [replay])).toEqual([{ count: 1 }]);
  });

  test('[SEC-OP-STOCK-CORRECTION-AC01] prepares the closed correction contract and rejects invalid discard reasons and PACKAGE positive adjustments', async () => {
    const terminal = await actor('stock_manager');
    const catalog = await stockCatalog('bulk');
    const stockLocation = await location();
    const validItem = { presentationId: catalog.presentationId, unitCount: 1, locationId: stockLocation };
    for (const command of [
      correction('discard', 'missing-reason', [validItem]),
      { ...correction('discard', 'avaria', [validItem]), note: 42 },
      { ...correction('discard', 'avaria', [validItem]), extra: true },
      correction('adjust_in', 'inventory', [{ packageCode: 'JG-000001' }]),
    ]) {
      const response = await api('POST', operations + '/prepare', terminal.token, {
        type: 'jg_stock_correction', idempotencyKey: randomUUID(), command,
      });
      expect(response.status).toBe(400);
    }
    const accepted = await api('POST', operations + '/prepare', terminal.token, {
      type: 'jg_stock_correction', idempotencyKey: randomUUID(),
      command: correction('discard', 'avaria', [validItem], 'quebrado'),
    });
    expect(accepted.status).toBe(200);
  });

  test('[SEC-OP-STOCK-CORRECTION-AC02] only a stock manager or administrator confirms and every other role receives the neutral denial', async () => {
    const catalog = await stockCatalog('bulk');
    const stockLocation = await location();
    await sql('insert into public.stock_lots(product_id,location_id,quantity) values ($1,$2,4)', [catalog.productId, stockLocation]);
    const operator = await actor('operator');
    const operationId = await prepare(operator.token, 'jg_stock_correction', correction('adjust_out', 'inventory', [{
      presentationId: catalog.presentationId, unitCount: 1, locationId: stockLocation,
    }]));
    expect((await confirm(operator, operationId)).body).toEqual({ ok: false, reason: 'denied' });
    expect(await sql('select state,result from public.operation_requests where id=$1', [operationId]))
      .toEqual([{ state: 'prepared', result: null }]);
    expect(await sql('select id from public.stock_movements where operation_id=$1', [operationId])).toEqual([]);

    const manager = await actor('stock_manager');
    const managerOperation = await prepare(manager.token, 'jg_stock_correction', correction('adjust_out', 'inventory', [{
      presentationId: catalog.presentationId, unitCount: 1, locationId: stockLocation,
    }]));
    expect((await confirm(manager, managerOperation)).body)
      .toMatchObject({ ok: true, operationId: managerOperation, movementId: expect.any(String) });

    const administrator = await actor('administrator');
    const administratorOperation = await prepare(administrator.token, 'jg_stock_correction', correction('adjust_out', 'inventory', [{
      presentationId: catalog.presentationId, unitCount: 1, locationId: stockLocation,
    }]));
    expect((await confirm(administrator, administratorOperation)).body)
      .toMatchObject({ ok: true, operationId: administratorOperation, movementId: expect.any(String) });
  });

  test('[SEC-OP-STOCK-CORRECTION-AC03] discard records reason/note and applied shortfall while adjust_in creates or sums a BULK lot', async () => {
    const terminal = await actor('stock_manager');
    const catalog = await stockCatalog('bulk', 2);
    const stockLocation = await location();
    await sql(`insert into public.stock_lots(product_id,location_id,expiry_date,quantity)
      values ($1,$2,'2032-04-05',3)`, [catalog.productId, stockLocation]);

    const discardId = await prepare(terminal.token, 'jg_stock_correction', correction('discard', 'vencido', [{
      presentationId: catalog.presentationId, unitCount: 3, locationId: stockLocation,
    }], 'retirado da prateleira'));
    const discardResult = await confirm(terminal, discardId);
    expect(discardResult.body).toMatchObject({ ok: true, operationId: discardId, movementId: expect.any(String) });
    expect(await sql(`select kind,reason,note from public.stock_movements where operation_id=$1`, [discardId]))
      .toEqual([{ kind: 'discard', reason: 'vencido', note: 'retirado da prateleira' }]);
    expect(await sql(`select requested_quantity,applied_quantity,shortfall_quantity from public.stock_movement_items
      where movement_id=(select (result->>'movementId')::uuid from public.operation_requests where id=$1)`, [discardId]))
      .toEqual([{ requested_quantity: '6', applied_quantity: '3', shortfall_quantity: '3' }]);

    const adjustInId = await prepare(terminal.token, 'jg_stock_correction', correction('adjust_in', 'inventory', [{
      presentationId: catalog.presentationId, unitCount: 2, locationId: stockLocation, expiryDate: '2032-04-05',
    }]));
    expect((await confirm(terminal, adjustInId)).body)
      .toMatchObject({ ok: true, operationId: adjustInId, movementId: expect.any(String) });
    expect(await sql(`select quantity from public.stock_lots where product_id=$1 and location_id=$2 and expiry_date='2032-04-05'`, [catalog.productId, stockLocation]))
      .toEqual([{ quantity: '4' }]);
  });

  test('[SEC-OP-STOCK-CORRECTION-AC04] discard and adjust_out consume PACKAGE only once and mark the correct terminal status', async () => {
    const terminal = await actor('stock_manager');
    const catalog = await stockCatalog('package');
    const stockLocation = await location();
    const [discardPackage] = await sql<{ code: string }>(`insert into public.stock_packages(product_id,presentation_id,location_id,quantity,received_by_employee)
      values ($1,$2,$3,8,$4) returning code`, [catalog.productId, catalog.presentationId, stockLocation, terminal.employeeId]);
    const discardId = await prepare(terminal.token, 'jg_stock_correction', correction('discard', 'avaria', [{ packageCode: discardPackage.code }]));
    expect((await confirm(terminal, discardId)).body)
      .toMatchObject({ ok: true, operationId: discardId, movementId: expect.any(String) });
    expect(await sql('select status from public.stock_packages where code=$1', [discardPackage.code]))
      .toEqual([{ status: 'discarded' }]);
    expect((await confirm(terminal, discardId)).body).toEqual({ ok: false, reason: 'denied' });

    const [adjustPackage] = await sql<{ code: string }>(`insert into public.stock_packages(product_id,presentation_id,location_id,quantity,received_by_employee)
      values ($1,$2,$3,9,$4) returning code`, [catalog.productId, catalog.presentationId, stockLocation, terminal.employeeId]);
    const adjustId = await prepare(terminal.token, 'jg_stock_correction', correction('adjust_out', 'inventory', [{ packageCode: adjustPackage.code }]));
    expect((await confirm(terminal, adjustId)).body)
      .toMatchObject({ ok: true, operationId: adjustId, movementId: expect.any(String) });
    expect(await sql('select status from public.stock_packages where code=$1', [adjustPackage.code]))
      .toEqual([{ status: 'adjusted_out' }]);
  });
});
