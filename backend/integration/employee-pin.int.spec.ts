import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

const scopeNames = ['employee', 'terminal', 'origin'] as const;
const scopes = () => scopeNames.map(() => randomBytes(32).toString('hex'));
const admit = async (keys: string[]) => (await sql<{ admitted: boolean }>(
  'select admitted from public.jg_admit_pin_attempt($1, $2, $3)', keys,
))[0].admitted;
const fail = async (keys: string[]) => (await sql<{ blocked: Date | null }>(
  'select public.jg_record_pin_failure($1, $2, $3) as blocked', keys,
))[0].blocked;

test('[SEC-TERM-CONFIRM-AC02] [SEC-PIN-AC03] [SEC-PIN-AC05] fifth failure within 15 minutes escalates blocks from 15 to 240 minutes', async () => {
  const keys = scopes();
  for (const minutes of [15, 30, 60, 120, 240, 240]) {
    for (let attempt = 0; attempt < 4; attempt++) {
      expect(await admit(keys)).toBe(true);
      expect(await fail(keys)).toBeNull();
    }
    // Keep four failures inside the window without a wall-clock wait.
    await sql(`update jg_private.pin_attempts set window_started_at = now() - interval '14 minutes'
      where subject_hash = any($1::text[])`, [keys]);
    expect(await admit(keys)).toBe(true);
    expect(await fail(keys)).not.toBeNull();
    expect(await admit(keys)).toBe(false);
    const rows = await sql(`select scope, extract(epoch from blocked_until - window_started_at)::int as seconds
      from jg_private.pin_attempts where subject_hash = any($1::text[]) order by scope`, [keys]);
    expect(rows).toEqual([...scopeNames].sort().map(scope => ({ scope, seconds: minutes * 60 })));
    await sql(`update jg_private.pin_attempts
      set window_started_at = now() - interval '16 minutes', blocked_until = now() - interval '1 second'
      where subject_hash = any($1::text[])`, [keys]);
  }

  const expired = scopes();
  for (let attempt = 0; attempt < 4; attempt++) expect(await fail(expired)).toBeNull();
  await sql(`update jg_private.pin_attempts set window_started_at = now() - interval '16 minutes'
    where subject_hash = any($1::text[])`, [expired]);
  expect(await fail(expired)).toBeNull();
  expect(await admit(expired)).toBe(true);
});

test('[SEC-TERM-CONFIRM-AC02] [SEC-PIN-AC03] [SEC-PIN-AC05] concurrent reservations stop at the tenth attempt in each shared scope', async () => {
  for (const [index, scope] of scopeNames.entries()) {
    const shared = scopes()[index];
    const withSharedScope = () => scopes().map((key, i) => i === index ? shared : key);
    const results = await Promise.all(Array.from({ length: 12 }, () => admit(withSharedScope())));
    expect(results.filter(Boolean)).toHaveLength(9);
    expect(await admit(withSharedScope())).toBe(false);
    expect(await admit(scopes())).toBe(true);
    const [row] = await sql(`select block_level,
      extract(epoch from blocked_until - window_started_at)::int as seconds
      from jg_private.pin_attempts where scope = $1 and subject_hash = $2`, [scope, shared]);
    expect(row).toEqual({ block_level: 1, seconds: 900 });
  }
  const expired = scopes();
  for (let attempt = 0; attempt < 9; attempt++) expect(await admit(expired)).toBe(true);
  await sql(`update jg_private.pin_attempts set window_started_at = now() - interval '16 minutes'
    where subject_hash = any($1::text[])`, [expired]);
  expect(await admit(expired)).toBe(true);
});

test('[SEC-PIN-AC03] concurrent failures share the employee block across terminals and origins', async () => {
  const employeeHash = scopes()[0];
  const distributed = () => [employeeHash, ...scopes().slice(1)];
  const keys = Array.from({ length: 5 }, distributed);
  await Promise.all(keys.map(fail));
  expect(await admit(distributed())).toBe(false);
  expect(await admit(scopes())).toBe(true);
  const [row] = await sql(`select block_level, failure_count,
    extract(epoch from blocked_until - window_started_at)::int as seconds
    from jg_private.pin_attempts where scope = 'employee' and subject_hash = $1`, [employeeHash]);
  expect(row).toEqual({ block_level: 1, failure_count: 0, seconds: 900 });
});

async function employee(role: 'administrator' | 'operator') {
  const id = `a${randomUUID().slice(1)}`;
  await sql(`with created as (
    insert into public.employees (id, display_name) values ($1, $2) returning id
  ) insert into public.employee_roles (employee_id, role) select id, $3 from created`, [id, `PIN test ${id}`, role]);
  return id;
}

async function admin() {
  const user = await createUser();
  const id = await employee('administrator');
  await sql(`with granted as (
    insert into public.user_roles (user_id, role) values ($1, 'administrator') returning user_id
  ) insert into public.admin_employee_links (user_id, employee_id) select user_id, $2 from granted`, [user.id, id]);
  return { id: user.id, token: await login(user.email) };
}

async function terminal(createdBy: string) {
  const user = await createUser();
  await sql('update auth.users set is_anonymous = true where id = $1', [user.id]);
  const token = await login(user.email);
  const { session_id: sessionId } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  const id = randomUUID();
  await sql(`with created as (
    insert into public.terminals (id, name, auth_user_id, active, created_by, activated_at)
    values ($1, $2, $3, true, $4, now()) returning id, auth_user_id
  ) insert into jg_private.terminal_sessions (session_id, terminal_id, auth_user_id)
    select $5, id, auth_user_id from created`, [id, `PIN terminal ${id}`, user.id, createdBy, sessionId]);
  return { id, sessionId, token, email: user.email, userId: user.id };
}

async function prepare(device: Awaited<ReturnType<typeof terminal>>) {
  const id = randomUUID();
  await sql(`insert into public.operation_requests
    (id, terminal_id, session_id, operation_type, idempotency_key, command, command_hash)
    values ($1, $2, $3, 'jg_reference_check', $1, '{"kind":"reference_check","v":1}',
      jg_private.command_hash('jg_reference_check', '{"kind":"reference_check","v":1}'))`, [id, device.id, device.sessionId]);
  return id;
}

const credential = async (employeeId: string) => (await sql<{
  encoded_hash: string;
  pepper_version: number;
  version: number;
}>(`select encoded_hash, pepper_version, credential_version::int as version
  from jg_private.employee_credentials where employee_id = $1`, [employeeId]))[0];

test('[SEC-PIN-AC03] [SEC-PIN-AC05] [SEC-TERM-CONFIRM-AC01] [SEC-TERM-CONFIRM-AC02] [SEC-TERM-CONFIRM-AC03] [SEC-TERM-CONFIRM-AC04] real terminal keeps one origin and one employee scope across spoofed headers and UUID case', async () => {
  const owner = await admin();
  const device = await terminal(owner.id);
  const employeeId = await employee('operator');
  const path = `/admin/employees/${employeeId}/pin`;
  const save = (pin: unknown, confirmation: unknown, token = owner.token) =>
    api('POST', path, token, { pin, confirmation });
  const operationId = await prepare(device);
  const confirm = (pin: unknown, id: string, address: string) => api(
    'POST', '/terminal/operations/confirm', device.token, { operationId, employeeId: id, pin },
    { 'x-forwarded-for': address, 'x-real-ip': address, forwarded: `for=${address}` },
  );

  const outsider = await createUser();
  expect((await save('0042', '0042', await login(outsider.email))).body.ok).toBe(false);
  for (const [pin, confirmation] of [[42, 42], ['042', '042'], ['004200', '004200'], ['００４２', '００４２'], ['0042', '0043']]) {
    expect((await save(pin, confirmation)).body).toEqual({ ok: false, reason: 'invalid_pin' });
  }
  expect(await credential(employeeId)).toBeUndefined();
  expect((await save('0042', '0042')).body).toEqual({ ok: true, credentialVersion: 1 });
  const first = await credential(employeeId);
  expect(first).toMatchObject({ pepper_version: 1, version: 1 });
  expect(first.encoded_hash).toMatch(/^pbkdf2-sha256\$600000\$[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{43}=$/);
  const [, , storedSalt, storedDigest] = first.encoded_hash.split('$');
  const unpeppered = pbkdf2Sync('0042', Buffer.from(storedSalt, 'base64'), 600000, 32, 'sha256');
  expect(unpeppered.toString('base64')).not.toBe(storedDigest);

  const attempts = () => sql<{ scope: string; subject_hash: string; attempt_count: number; failure_count: number }>(
    'select scope, subject_hash, attempt_count, failure_count from jg_private.pin_attempts',
  );
  const before = await attempts();
  expect((await confirm('004200', employeeId, '192.0.2.10')).body).toEqual({ ok: false, reason: 'denied' });
  expect((await confirm('9999', employeeId.toUpperCase(), '192.0.2.11')).body).toEqual({ ok: false, reason: 'denied' });
  const changed = (await attempts()).filter(row => {
    const previous = before.find(item => item.scope === row.scope && item.subject_hash === row.subject_hash);
    return !previous || previous.attempt_count !== row.attempt_count || previous.failure_count !== row.failure_count;
  });
  expect(changed.map(row => row.scope).sort()).toEqual([...scopeNames].sort());
  for (const row of changed) {
    expect(row.attempt_count).toBe(2);
    expect(row.failure_count).toBe(2);
  }
  expect((await sql('select state from public.operation_requests where id = $1', [operationId]))[0]).toEqual({ state: 'prepared' });
  expect((await confirm('0042', employeeId.toUpperCase(), '192.0.2.12')).body).toEqual({ ok: true, operationId });

  expect((await save('0042', '0042')).body).toEqual({ ok: true, credentialVersion: 2 });
  const second = await credential(employeeId);
  expect(second.encoded_hash.split('$')[2]).not.toBe(first.encoded_hash.split('$')[2]);

  // Persist a legacy six-digit credential with a fixture-only pepper. The earlier
  // request against the live four-digit hash checks that input is never truncated.
  const legacyId = await employee('operator');
  const legacyPin = '001234';
  const salt = randomBytes(16);
  const digest = pbkdf2Sync(legacyPin + 'fixture-only-pepper', salt, 600000, 32, 'sha256');
  const encoded = `pbkdf2-sha256$600000$${salt.toString('base64')}$${digest.toString('base64')}`;
  await sql(`insert into jg_private.employee_credentials
    (employee_id, encoded_hash, algorithm, parameters, pepper_version, credential_version)
    values ($1, $2, 'pbkdf2-sha256', '{"iterations":600000}', 1, 1)`, [legacyId, encoded]);
  const legacyPath = `/admin/employees/${legacyId}/pin`;
  const legacyOperation = await prepare(device);
  const confirmLegacy = (pin: string) => api('POST', '/terminal/operations/confirm', device.token,
    { operationId: legacyOperation, employeeId: legacyId, pin });
  expect((await api('GET', legacyPath, owner.token)).body).toEqual({ ok: true, configured: true, credentialVersion: 1 });
  expect((await confirmLegacy(legacyPin)).body).toEqual({ ok: false, reason: 'denied' });
  expect((await confirmLegacy(legacyPin.slice(0, 4))).body).toEqual({ ok: false, reason: 'denied' });
  expect(await credential(legacyId)).toEqual({ encoded_hash: encoded, pepper_version: 1, version: 1 });
  expect((await api('POST', legacyPath, owner.token, { pin: '0012', confirmation: '0012' })).body)
    .toEqual({ ok: true, credentialVersion: 2 });
  expect((await confirmLegacy('0012')).body).toEqual({ ok: true, operationId: legacyOperation });

  const pending = await prepare(device);
  const request = (id: string, token = device.token) => api('POST', '/terminal/operations/confirm', token,
    { operationId: id, employeeId, pin: '0042' });
  const denied = { ok: false, reason: 'denied' };
  const otherDevice = await terminal(owner.id);
  expect((await request(pending, otherDevice.token)).body).toEqual(denied);
  const secondToken = await login(device.email);
  const { session_id: secondSession } = JSON.parse(Buffer.from(secondToken.split('.')[1], 'base64url').toString('utf8'));
  expect(secondSession).not.toBe(device.sessionId);
  await sql('insert into jg_private.terminal_sessions (session_id, terminal_id, auth_user_id) values ($1, $2, $3)',
    [secondSession, device.id, device.userId]);
  expect((await request(pending, secondToken)).body).toEqual(denied);
  const audit = (id: string) => sql('select event_type, details from public.audit_events where operation_id = $1 order by event_type', [id]);

  // Fail the final audit insert for this operation only, after the earlier transactional writes.
  const constraint = 'confirm_test_' + pending.replaceAll('-', '');
  await sql(`alter table public.audit_events add constraint ${constraint}
    check (operation_id <> '${pending}' or event_type <> 'reference_command_executed') not valid`);
  try {
    const response = await request(pending);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: false, reason: 'unavailable' });
    expect(await audit(pending)).toEqual([]);
    expect(await sql('select id from jg_private.operation_authorizations where operation_id = $1', [pending])).toEqual([]);
    expect(await sql('select state, result from public.operation_requests where id = $1', [pending]))
      .toEqual([{ state: 'prepared', result: null }]);
  } finally {
    await sql(`alter table public.audit_events drop constraint ${constraint}`);
  }

  const contested = await prepare(device);
  const responses = await Promise.all([request(contested), request(contested)]);
  expect(responses.map(response => response.status)).toEqual([200, 200]);
  expect(responses.map(response => response.body)).toEqual(expect.arrayContaining([{ ok: true, operationId: contested }, denied]));
  expect((await request(contested)).body).toEqual(denied);
  expect(await audit(contested)).toEqual([
    { event_type: 'command_authorization_consumed', details: { credential_version: 2, required_role: 'operator' } },
    { event_type: 'reference_command_executed', details: { synthetic: true, stock_effect: false } },
  ]);
  expect(await sql('select used_at is not null as used from jg_private.operation_authorizations where operation_id = $1', [contested]))
    .toEqual([{ used: true }]);
  const revoked = await prepare(device);
  const [{ command_hash: hash }] = await sql('select command_hash from public.operation_requests where id = $1', [revoked]);
  const execute = (version: number, commandHash: string, credentialVersion: number) =>
    sql("select public.jg_execute_reference_check($1,$2,$3,$4,$5,$6,$7,'operator',$8)",
      [revoked, version, commandHash, device.id, device.sessionId, employeeId, credentialVersion, randomUUID()]);
  const rejection = { code: 'PT403' };
  await expect(execute(1, hash, 1)).rejects.toMatchObject(rejection);
  await expect(execute(2, hash, 2)).rejects.toMatchObject(rejection);
  await expect(execute(1, '0'.repeat(64), 2)).rejects.toMatchObject(rejection);
  await sql("delete from public.employee_roles where employee_id = $1 and role = 'operator'", [employeeId]);
  await expect(execute(1, hash, 2)).rejects.toMatchObject(rejection);
  await sql("insert into public.employee_roles (employee_id, role) values ($1, 'operator')", [employeeId]);
  await sql('update jg_private.terminal_sessions set revoked_at = now() where session_id = $1', [device.sessionId]);
  await expect(execute(1, hash, 2)).rejects.toMatchObject(rejection);
  expect((await request(revoked)).body).toEqual(denied);
  expect(await sql('select state from public.operation_requests where id = $1', [revoked])).toEqual([{ state: 'prepared' }]);
});

test('[SEC-PIN-AC05] failed credential write preserves ticket, concurrent replay saves once and revokes old authorization', async () => {
  const owner = await admin();
  const device = await terminal(owner.id);
  const employeeId = await employee('operator');
  const operationId = await prepare(device);
  const path = `/admin/employees/${employeeId}/pin`;
  expect((await api('POST', path, owner.token, { pin: '0073', confirmation: '0073' })).body)
    .toEqual({ ok: true, credentialVersion: 1 });
  const first = await credential(employeeId);
  const [{ id: authorization }] = await sql<{ id: string }>(
    "select public.jg_issue_operation_authorization($1, $2, 1, 'operator') as id", [operationId, employeeId],
  );
  // Open a ticket through the authenticated RPC using claims from the real Auth session.
  const claims = Buffer.from(owner.token.split('.')[1], 'base64url').toString('utf8');
  const [{ id: ticket }] = await sql<{ id: string }>(`with caller as materialized (
    select set_config('request.jwt.claims', $1, true)
  ) select public.jg_admin_begin_pin_change($2, $3) as id from caller`, [claims, employeeId, randomUUID()]);
  const write = (hash: string) => sql('select public.jg_server_set_employee_pin($1, $2, 1)::int as version', [ticket, hash]);
  const state = async () => (await sql(`select t.used_at is not null as consumed,
    a.revoked_at is not null as revoked, e.credential_version::int as version
    from jg_private.pin_change_tickets t
    join public.employees e on e.id = t.employee_id
    join jg_private.operation_authorizations a on a.employee_id = e.id
    where t.id = $1 and a.id = $2`, [ticket, authorization]))[0];

  await expect(write(first.encoded_hash.replace('$600000$', '$599999$'))).rejects.toThrow('Invalid credential cost');
  expect(await state()).toEqual({ consumed: false, revoked: false, version: 1 });
  expect(await credential(employeeId)).toEqual(first);

  const writes = await Promise.allSettled([write(first.encoded_hash), write(first.encoded_hash)]);
  expect(writes.filter(result => result.status === 'fulfilled')).toEqual([{ status: 'fulfilled', value: [{ version: 2 }] }]);
  expect(writes.filter(result => result.status === 'rejected')).toEqual([
    { status: 'rejected', reason: expect.objectContaining({ message: 'PIN change request unavailable' }) },
  ]);
  expect(await state()).toEqual({ consumed: true, revoked: true, version: 2 });
  expect(await credential(employeeId)).toEqual({ ...first, version: 2 });
  await expect(sql("select public.jg_issue_operation_authorization($1, $2, 1, 'operator')", [operationId, employeeId]))
    .rejects.toThrow('Employee unavailable');
});
