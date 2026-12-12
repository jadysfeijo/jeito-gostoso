import { createHash, randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

const adminEmployees = '/admin/employees';
const adminTerminals = '/admin/terminals';
const activateTerminal = '/terminal/activate';
const terminalOperations = '/terminal/operations';

async function administrator() {
  const user = await createUser();
  const [{ id: employeeId }] = await sql<{ id: string }>(`with employee as (
    insert into public.employees(display_name) values ($2) returning id
  ), membership as (
    insert into public.employee_roles(employee_id, role) select id, 'administrator' from employee
  ), granted as (
    insert into public.user_roles(user_id, role) values ($1, 'administrator') returning user_id
  )
  insert into public.admin_employee_links(user_id, employee_id)
    select granted.user_id, employee.id from granted cross join employee
    returning employee_id as id`, [user.id, `E2E administrator ${user.id}`]);
  return { ...user, employeeId, token: await login(user.email) };
}

async function device() {
  const user = await createUser();
  await sql('update auth.users set is_anonymous = true where id = $1', [user.id]);
  return { ...user, token: await login(user.email) };
}

async function createOperator(adminToken: string, name: string) {
  const created = await api('POST', adminEmployees, adminToken, { name });
  expect(created.status).toBe(201);
  expect(created.body).toEqual({ employeeId: expect.any(String) });
  const employeeId = created.body.employeeId as string;

  expect((await api('PATCH', `${adminEmployees}/${employeeId}/role`, adminToken,
    { role: 'operator', granted: true })).body).toEqual({ ok: true });
  return employeeId;
}

async function enroll(adminToken: string, name: string) {
  const created = await api('POST', adminTerminals, adminToken, { name });
  expect(created.status).toBe(201);
  expect(created.headers.get('cache-control')).toBe('no-store');
  expect(created.body).toEqual({
    terminalId: expect.any(String), activationCode: expect.stringMatching(/^[0-9a-f]{64}$/), expiresAt: expect.any(String),
  });
  return {
    id: created.body.terminalId as string,
    code: created.body.activationCode as string,
    name,
  };
}

test('[QA-M1-E2E-AC01] real Supabase journey creates an operator and PIN, activates a terminal, selects the operator and confirms the operation', async () => {
  const owner = await administrator();
  const employeeName = `E2E operator ${randomUUID()}`;
  const employeeId = await createOperator(owner.token, employeeName);

  const beforePin = await api('GET', `${adminEmployees}/${employeeId}`, owner.token);
  expect(beforePin.body).toEqual({
    id: employeeId, displayName: employeeName, active: true, roles: ['operator'], hasPin: false,
  });
  const pin = '0042';
  const pinSaved = await api('POST', `${adminEmployees}/${employeeId}/pin`, owner.token, { pin, confirmation: pin });
  expect(pinSaved.body).toEqual({ ok: true, credentialVersion: 1 });

  const terminal = await enroll(owner.token, `E2E terminal ${randomUUID()}`);
  const client = await device();
  expect((await api('POST', activateTerminal, owner.token, { code: terminal.code })).status).toBe(401);
  const activated = await api('POST', activateTerminal, client.token, { code: terminal.code });
  expect(activated.body).toEqual({ terminalId: terminal.id, name: terminal.name });
  expect((await api('GET', '/terminal/me', client.token)).body).toEqual({
    terminalId: terminal.id, sessionId: expect.any(String),
  });

  const picker = await api('GET', '/terminal/employees', client.token);
  expect(picker.status).toBe(200);
  expect(picker.body.items).toEqual(expect.arrayContaining([
    { id: employeeId, displayName: employeeName, hasPin: true },
  ]));
  expect(picker.text).not.toContain(pin);
  expect((await api('GET', terminalOperations, client.token)).body).toEqual({ items: [
    {
      type: 'jg_reference_check', name: 'Verificação de referência',
      description: 'Verificação técnica da autorização do terminal, sem alteração de estoque.',
    },
    { type: 'jg_stock_receipt', name: 'Dar entrada', description: 'Registra entrada BULK ou PACKAGE no estoque.' },
    { type: 'jg_stock_withdrawal', name: 'Retirar do estoque', description: 'Retira lotes ou uma embalagem inteira com destino.' },
    { type: 'jg_stock_transfer', name: 'Transferir', description: 'Transfere lotes ou uma embalagem entre locais.' },
    { type: 'jg_stock_correction', name: 'Descarte e ajuste', description: 'Corrige estoque com autorização de gestor ou administrador.' },
  ] });

  const prepare = async () => api('POST', `${terminalOperations}/prepare`, client.token, {
    type: 'jg_reference_check', idempotencyKey: randomUUID(),
  });

  const rejected = await prepare();
  expect(rejected.status).toBe(200);
  expect((await api('POST', `${terminalOperations}/confirm`, client.token, {
    operationId: rejected.body.operationId, employeeId, pin: '9999',
  })).body).toEqual({ ok: false, reason: 'denied' });
  expect(await sql('select state, result from public.operation_requests where id = $1', [rejected.body.operationId]))
    .toEqual([{ state: 'prepared', result: null }]);

  const prepared = await prepare();
  expect(prepared.status).toBe(200);
  const confirmed = await api('POST', `${terminalOperations}/confirm`, client.token, {
    operationId: prepared.body.operationId, employeeId, pin,
  });
  expect(confirmed.body).toEqual({ ok: true, operationId: prepared.body.operationId });
  expect(confirmed.text).not.toContain(pin);
  expect(await sql('select state, result from public.operation_requests where id = $1', [prepared.body.operationId]))
    .toEqual([expect.objectContaining({
      state: 'confirmed', result: expect.objectContaining({
        kind: 'reference_check', synthetic: true, stock_effect: false, confirmed_by: employeeId,
      }),
    })]);
});

test('[QA-M1-E2E-AC02] revoking an activated terminal invalidates its real Auth session so every terminal endpoint returns the T01 unauthenticated state', async () => {
  const owner = await administrator();
  const employeeId = await createOperator(owner.token, `Revoked E2E operator ${randomUUID()}`);
  const pin = '0073';
  expect((await api('POST', `${adminEmployees}/${employeeId}/pin`, owner.token, { pin, confirmation: pin })).body)
    .toEqual({ ok: true, credentialVersion: 1 });

  const terminal = await enroll(owner.token, `Revoked E2E terminal ${randomUUID()}`);
  const client = await device();
  expect((await api('POST', activateTerminal, client.token, { code: terminal.code })).status).toBe(200);
  const prepared = await api('POST', `${terminalOperations}/prepare`, client.token, {
    type: 'jg_reference_check', idempotencyKey: randomUUID(),
  });
  expect(prepared.status).toBe(200);

  expect((await api('DELETE', `${adminTerminals}/${terminal.id}`, owner.token)).body).toEqual({ ok: true });
  for (const path of ['/terminal/me', '/terminal/employees', terminalOperations]) {
    expect((await api('GET', path, client.token)).status).toBe(401);
  }
  const confirmation = await api('POST', `${terminalOperations}/confirm`, client.token, {
    operationId: prepared.body.operationId, employeeId, pin,
  });
  expect(confirmation.body).toEqual({ ok: false, reason: 'denied' });
  expect(confirmation.text).not.toContain(pin);
  expect(await sql('select revoked_at is not null as revoked from jg_private.terminal_sessions where terminal_id = $1', [terminal.id]))
    .toEqual([{ revoked: true }]);
  expect(await sql('select state, result from public.operation_requests where id = $1', [prepared.body.operationId]))
    .toEqual([{ state: 'prepared', result: null }]);
});

test('[QA-M1-E2E-AC03] invalid and concurrent confirmations never authorize an operation or expose the operator PIN', async () => {
  const owner = await administrator();
  const employeeId = await createOperator(owner.token, `Protected E2E operator ${randomUUID()}`);
  const pin = '0042';
  expect((await api('POST', `${adminEmployees}/${employeeId}/pin`, owner.token, { pin, confirmation: pin })).body)
    .toEqual({ ok: true, credentialVersion: 1 });
  const terminal = await enroll(owner.token, `Protected E2E terminal ${randomUUID()}`);
  const client = await device();
  expect((await api('POST', activateTerminal, client.token, { code: terminal.code })).status).toBe(200);
  const prepare = () => api('POST', `${terminalOperations}/prepare`, client.token, {
    type: 'jg_reference_check', idempotencyKey: randomUUID(),
  });

  const invalid = await prepare();
  expect(invalid.status).toBe(200);
  const failures = await Promise.all([
    api('POST', `${terminalOperations}/confirm`, client.token, {
      operationId: invalid.body.operationId, employeeId, pin: '9999',
    }),
    api('POST', `${terminalOperations}/confirm`, client.token, {
      operationId: invalid.body.operationId, employeeId: randomUUID(), pin,
    }),
  ]);
  for (const failure of failures) {
    expect(failure.status).toBe(200);
    expect(failure.body).toEqual({ ok: false, reason: 'denied' });
    expect(failure.text).not.toContain(pin);
  }
  expect(await sql('select state, result from public.operation_requests where id = $1', [invalid.body.operationId]))
    .toEqual([{ state: 'prepared', result: null }]);

  const contested = await prepare();
  expect(contested.status).toBe(200);
  const attempts = await Promise.all([0, 1].map(() => api('POST', `${terminalOperations}/confirm`, client.token, {
    operationId: contested.body.operationId, employeeId, pin,
  })));
  expect(attempts.map(attempt => attempt.status)).toEqual([200, 200]);
  expect(attempts.map(attempt => attempt.body)).toEqual(expect.arrayContaining([
    { ok: true, operationId: contested.body.operationId },
    { ok: false, reason: 'denied' },
  ]));
  for (const attempt of attempts) expect(attempt.text).not.toContain(pin);
  expect(await sql('select state, result from public.operation_requests where id = $1', [contested.body.operationId]))
    .toEqual([expect.objectContaining({ state: 'confirmed', result: expect.objectContaining({ confirmed_by: employeeId }) })]);
  const audit = await sql('select details from public.audit_events where operation_id = $1', [contested.body.operationId]);
  expect(JSON.stringify(audit)).not.toContain(pin);
});

test('[QA-M1-E2E-AC04] real Supabase flow keeps credentials and activation codes private, rejects replay, and immediately blocks a revoked terminal', async () => {
  const owner = await administrator();
  const employeeId = await createOperator(owner.token, `Private E2E operator ${randomUUID()}`);
  const pin = '0073';
  expect((await api('POST', `${adminEmployees}/${employeeId}/pin`, owner.token, { pin, confirmation: pin })).body)
    .toEqual({ ok: true, credentialVersion: 1 });

  const outsider = await createUser();
  const forbiddenName = `Forbidden E2E ${randomUUID()}`;
  expect((await api('POST', adminEmployees, await login(outsider.email), { name: forbiddenName })).status).toBe(403);
  expect(await sql('select id from public.employees where display_name = $1', [forbiddenName])).toEqual([]);

  const terminal = await enroll(owner.token, `Private E2E terminal ${randomUUID()}`);
  const metadata = await api('GET', `${adminTerminals}/${terminal.id}`, owner.token);
  expect(metadata.body).toEqual({ id: terminal.id, name: terminal.name, status: 'awaiting_activation' });
  expect(metadata.text).not.toContain(terminal.code);
  expect(await sql('select token_hash from jg_private.terminal_enrollments where terminal_id = $1', [terminal.id]))
    .toEqual([{ token_hash: createHash('sha256').update(terminal.code).digest('hex') }]);
  const audit = await sql('select details from public.audit_events where terminal_id = $1', [terminal.id]);
  expect(JSON.stringify(audit)).not.toContain(terminal.code);
  expect(await sql('select encoded_hash = $2 as leaked from jg_private.employee_credentials where employee_id = $1', [employeeId, pin]))
    .toEqual([{ leaked: false }]);

  const client = await device();
  expect((await api('POST', activateTerminal, client.token, { code: terminal.code })).status).toBe(200);
  const replay = await device();
  const replayed = await api('POST', activateTerminal, replay.token, { code: terminal.code });
  expect(replayed.status).toBe(409);
  expect(replayed.text).not.toContain(terminal.code);

  const prepared = await api('POST', `${terminalOperations}/prepare`, client.token, {
    type: 'jg_reference_check', idempotencyKey: randomUUID(),
  });
  expect(prepared.status).toBe(200);
  expect((await api('DELETE', `${adminTerminals}/${terminal.id}`, owner.token)).body).toEqual({ ok: true });
  expect((await api('GET', '/terminal/me', client.token)).status).toBe(401);
  expect((await api('GET', '/terminal/employees', client.token)).status).toBe(401);
  expect((await api('POST', `${terminalOperations}/confirm`, client.token, {
    operationId: prepared.body.operationId, employeeId, pin,
  })).body).toEqual({ ok: false, reason: 'denied' });
  expect(await sql('select state, result from public.operation_requests where id = $1', [prepared.body.operationId]))
    .toEqual([{ state: 'prepared', result: null }]);
});
