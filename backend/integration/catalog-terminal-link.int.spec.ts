import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

const opType = 'jg_catalog_link_barcode';
const pin = '0042';

// Integration CI gives the backend PIN_PEPPER_V1=$IT_PIN_PEPPER; the test process only sees IT_PIN_PEPPER.
async function employee(role: 'administrator' | 'stock_manager' | 'operator', active = true) {
  const id = randomUUID();
  const salt = randomBytes(16);
  const digest = pbkdf2Sync(pin + (process.env.PIN_PEPPER_V1 || process.env.IT_PIN_PEPPER || 'integration-pepper'), salt, 600000, 32, 'sha256');
  const encoded = `pbkdf2-sha256$600000$${salt.toString('base64')}$${digest.toString('base64')}`;
  await sql('insert into public.employees(id, display_name, active) values ($1, $2, $3)', [id, `Catalog link ${id}`, active]);
  await sql('insert into public.employee_roles(employee_id, role) values ($1, $2)', [id, role]);
  await sql(`insert into jg_private.employee_credentials(employee_id, encoded_hash, algorithm, parameters, pepper_version, credential_version)
      values ($1, $2, 'pbkdf2-sha256', '{"iterations":600000}', 1, 1)`, [id, encoded]);
  return id;
}

async function terminal() {
  const owner = await createUser();
  const device = await createUser();
  await sql('update auth.users set is_anonymous = true where id = $1', [device.id]);
  const terminalId = randomUUID();
  const token = await login(device.email);
  const sessionId = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).session_id;
  await sql(`insert into public.terminals(id,name,auth_user_id,active,created_by,activated_at)
    values ($1,$2,$3,true,$4,now())`, [terminalId, `Catalog link terminal ${terminalId}`, device.id, owner.id]);
  await sql('insert into jg_private.terminal_sessions(session_id,terminal_id,auth_user_id) values ($1,$2,$3)', [sessionId, terminalId, device.id]);
  return { token, terminalId, sessionId };
}

async function presentation() {
  const product = randomUUID();
  const presentationId = randomUUID();
  await sql(`insert into public.products(id,name,base_unit,control_mode,storage_type)
    values ($1,$2,'un','bulk','dry')`, [product, `Link product ${product}`]);
  await sql(`insert into public.product_presentations(id,product_id,description,kind,default_content)
    values ($1,$2,$3,'unit',1)`, [presentationId, product, 'Unit']);
  return presentationId;
}

async function prepare(token: string, presentationId: string, code = `NEW-${randomUUID()}`) {
  return api('POST', '/terminal/operations/prepare', token, {
    type: opType, idempotencyKey: randomUUID(),
    command: { kind: 'catalog_link_barcode', v: 1, code, symbology: 'other', presentationId },
  });
}

test('[SEC-OP-CATALOG-LINK-AC01] prepares the exact catalog command and confirms it through the PIN flow', async () => {
  const device = await terminal();
  const presentationId = await presentation();
  const manager = await employee('stock_manager');
  const prepared = await prepare(device.token, presentationId);
  expect(prepared.status).toBe(200);
  expect(await sql('select operation_type, command from public.operation_requests where id = $1', [prepared.body.operationId]))
    .toEqual([{ operation_type: opType, command: {
      kind: 'catalog_link_barcode', v: 1, code: expect.any(String), symbology: 'other', presentationId,
    } }]);
  const confirmed = await api('POST', '/terminal/operations/confirm', device.token,
    { operationId: prepared.body.operationId, employeeId: manager, pin });
  expect(confirmed.body).toEqual({ ok: true, operationId: prepared.body.operationId });
  expect(await sql(`select presentation_id, code, symbology, created_by_employee, terminal_id
    from public.presentation_barcodes where created_by_employee = $1`, [manager]))
    .toEqual([expect.objectContaining({ presentation_id: presentationId, created_by_employee: manager, terminal_id: device.terminalId })]);
});

test('[SEC-OP-CATALOG-LINK-AC02] gives the same generic denial to operator and inactive employees', async () => {
  const device = await terminal();
  const presentationId = await presentation();
  for (const id of [await employee('operator'), await employee('stock_manager', false)]) {
    const prepared = await prepare(device.token, presentationId);
    const result = await api('POST', '/terminal/operations/confirm', device.token,
      { operationId: prepared.body.operationId, employeeId: id, pin });
    expect(result.body).toEqual({ ok: false, reason: 'denied' });
    expect(result.text).not.toContain(pin);
  }
});

test('[SEC-OP-CATALOG-LINK-AC03] consumes once and records employee and terminal audit data', async () => {
  const device = await terminal();
  const presentationId = await presentation();
  const manager = await employee('administrator');
  const prepared = await prepare(device.token, presentationId);
  const body = { operationId: prepared.body.operationId, employeeId: manager, pin };
  expect((await api('POST', '/terminal/operations/confirm', device.token, body)).body.ok).toBe(true);
  expect((await api('POST', '/terminal/operations/confirm', device.token, body)).body).toEqual({ ok: false, reason: 'denied' });
  expect(await sql(`select state from public.operation_requests where id=$1`, [body.operationId])).toEqual([{ state: 'confirmed' }]);
  expect(await sql(`select employee_id,terminal_id,event_type from public.audit_events
    where operation_id=$1 and event_type='catalog_barcode_linked'`, [body.operationId]))
    .toEqual([{ employee_id: manager, terminal_id: device.terminalId, event_type: 'catalog_barcode_linked' }]);
});

test('[SEC-OP-CATALOG-LINK-AC04] rejects a code linked after preparation and a competing confirmation', async () => {
  const device = await terminal();
  const firstPresentation = await presentation();
  const secondPresentation = await presentation();
  const manager = await employee('stock_manager');
  const code = `RACE-${randomUUID()}`;
  const first = await prepare(device.token, firstPresentation, code);
  const second = await prepare(device.token, secondPresentation, code);
  const results = await Promise.all([first, second].map(operation => api('POST', '/terminal/operations/confirm', device.token,
    { operationId: operation.body.operationId, employeeId: manager, pin })));
  expect(results.filter(result => result.body?.ok === true)).toHaveLength(1);
  expect(results.filter(result => result.body?.reason === 'denied')).toHaveLength(1);
  expect(await sql('select count(*)::int as count from public.presentation_barcodes where code=$1 and active', [code]))
    .toEqual([{ count: 1 }]);
  expect(await sql(`select count(*)::int as count from public.audit_events
    where event_type='catalog_barcode_linked' and details->>'code'=$1`, [code]))
    .toEqual([{ count: 1 }]);
});
