import assert from 'node:assert/strict';
import { pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import pg from 'pg';

const env = process.env;
const iterations = 600000;
const algorithm = 'pbkdf2-sha256';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(value) {
  assert.equal(typeof value, 'string');
  assert.match(value, uuidPattern);
}

async function request(origin, path, { bearer, apiKey, body } = {}) {
  const headers = { accept: 'application/json' };
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  if (apiKey) headers.apikey = apiKey;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(origin + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, data: await response.json() };
}

async function readState(db, employeeId) {
  const { rows } = await db.query(`
    SELECT e.active, e.credential_version::text AS version,
           c.encoded_hash, c.algorithm, c.parameters, c.pepper_version,
           c.credential_version::text AS pin_version
    FROM public.employees e
    LEFT JOIN jg_private.employee_credentials c ON c.employee_id = e.id
    WHERE e.id = $1`, [employeeId]);
  assert.equal(rows.length, 1);
  return rows[0];
}

async function readTickets(db, employeeId) {
  const { rows } = await db.query(`
    SELECT id, admin_user_id, correlation_id, issued_at::text, expires_at::text, used_at::text,
           coalesce(used_at >= issued_at AND used_at < expires_at, false) AS consumed_in_window
    FROM jg_private.pin_change_tickets WHERE employee_id = $1 ORDER BY id`, [employeeId]);
  return rows;
}

function decodeCanonicalBase64(text, length) {
  const bytes = Buffer.from(text, 'base64');
  assert.equal(bytes.length, length);
  assert.equal(bytes.toString('base64'), text);
  return bytes;
}

function assertStoredMetadata(state, version, pepperVersion) {
  assert.equal(state.active, true);
  assert.equal(state.version, String(version));
  assert.equal(state.pin_version, String(version));
  assert.equal(state.algorithm, algorithm);
  assert.deepEqual(state.parameters, { iterations });
  assert.equal(state.pepper_version, pepperVersion);
}

async function run() {
  const api = 'http://qa-backend:3000';
  const supabase = 'http://qa-supabase:8000';
  assert.equal(env.QA_API_URL, api);
  assert.equal(env.QA_SUPABASE_URL, supabase);
  const dbUrl = new URL(env.QA_DB_URL);
  assert.equal(dbUrl.protocol, 'postgresql:');
  assert.equal(dbUrl.host, 'qa-db:5432');
  assert.equal(dbUrl.pathname, '/postgres');
  assert.equal(dbUrl.search + dbUrl.hash, '');
  const { QA_ANON_KEY: anonKey, QA_SERVICE_KEY: serviceKey, QA_ADMIN_EMAIL: email,
    QA_PASSWORD: password, QA_PIN_PEPPER: pepper } = env;
  assert.ok(anonKey && serviceKey && email && password && pepper);

  const login = await request(supabase, '/auth/v1/token?grant_type=password', {
    apiKey: anonKey,
    body: { email, password },
  });
  assert.equal(login.status, 200);
  const bearer = login.data.access_token;
  assert.equal(typeof bearer, 'string');
  assert.ok(bearer.length);
  const adminId = login.data.user.id;
  assertUuid(adminId);

  const adminRpc = (name, body) => request(supabase, `/rest/v1/rpc/${name}`, {
    apiKey: anonKey, bearer, body,
  });
  const db = new pg.Client({ connectionString: dbUrl.href, connectionTimeoutMillis: 10000, query_timeout: 10000 });
  try {
    await db.connect();

    async function createEmployee() {
      const result = await adminRpc('jg_admin_create_employee', {
        p_display_name: `QA PIN ${randomUUID()}`,
        p_correlation_id: randomUUID(),
      });
      assert.equal(result.status, 200);
      const employeeId = result.data;
      assertUuid(employeeId);
      assert.deepEqual(await readState(db, employeeId), {
        active: true, version: '1', encoded_hash: null, algorithm: null,
        parameters: null, pepper_version: null, pin_version: null,
      });
      assert.deepEqual(await readTickets(db, employeeId), []);
      return employeeId;
    }

    const employeeId = await createEmployee();
    const path = `/admin/employees/${employeeId}/pin`;
    const pin = '0429';
    const seenTickets = new Set();
    let previousSalt;
    for (const version of [1, 2]) {
      const saved = await request(api, path, { bearer, body: { pin, confirmation: pin } });
      assert.equal(saved.status, 201);
      assert.deepEqual(saved.data, { ok: true, credentialVersion: version });

      const state = await readState(db, employeeId);
      assertStoredMetadata(state, version, 1);
      assert.equal(typeof state.encoded_hash, 'string');
      const parts = state.encoded_hash.split('$');
      assert.equal(parts.length, 4);
      assert.deepEqual(parts.slice(0, 2), [algorithm, String(iterations)]);
      const salt = decodeCanonicalBase64(parts[2], 16);
      const hash = decodeCanonicalBase64(parts[3], 32);
      const derived = pbkdf2Sync(pin + pepper, salt, iterations, 32, 'sha256');
      assert.ok(timingSafeEqual(hash, derived));
      if (previousSalt !== undefined) assert.notEqual(parts[2], previousSalt);
      previousSalt = parts[2];

      const tickets = await readTickets(db, employeeId);
      assert.equal(tickets.length, version);
      const newTickets = tickets.filter(ticket => !seenTickets.has(ticket.id));
      assert.equal(newTickets.length, 1);
      for (const ticket of tickets) {
        assert.equal(ticket.admin_user_id, adminId);
        assert.equal(ticket.consumed_in_window, true);
      }
      seenTickets.add(newTickets[0].id);

      const status = await request(api, path, { bearer });
      assert.equal(status.status, 200);
      assert.deepEqual(status.data, { ok: true, configured: true, credentialVersion: version });
    }

    const rpcEmployeeId = await createEmployee();
    const correlationId = randomUUID();
    const opened = await adminRpc('jg_admin_begin_pin_change', {
      p_employee_id: rpcEmployeeId, p_correlation_id: correlationId,
    });
    assert.equal(opened.status, 200);
    const ticketId = opened.data;
    assertUuid(ticketId);
    const before = await readState(db, rpcEmployeeId);
    assert.equal(before.version, '1');
    assert.equal(before.pin_version, null);
    const beforeTickets = await readTickets(db, rpcEmployeeId);
    assert.equal(beforeTickets.length, 1);
    const [ticket] = beforeTickets;
    assert.equal(ticket.id, ticketId);
    assert.equal(ticket.correlation_id, correlationId);
    assert.equal(ticket.admin_user_id, adminId);
    assert.equal(ticket.used_at, null);

    const salt = randomBytes(16);
    const hash = pbkdf2Sync('0735' + pepper, salt, iterations, 32, 'sha256');
    const encodedHash = [algorithm, iterations, salt.toString('base64'), hash.toString('base64')].join('$');
    const saveRpc = pepperVersion => request(supabase, '/rest/v1/rpc/jg_server_set_employee_pin', {
      apiKey: serviceKey,
      bearer: serviceKey.startsWith('sb_') ? undefined : serviceKey,
      body: { p_ticket_id: ticketId, p_encoded_hash: encodedHash, p_pepper_version: pepperVersion },
    });

    const rejected = await saveRpc(0);
    assert.equal(rejected.status, 400);
    assert.equal(rejected.data.code, 'P0001');
    assert.equal(rejected.data.message, 'Invalid pepper version');
    assert.deepEqual(await readState(db, rpcEmployeeId), before);
    assert.deepEqual(await readTickets(db, rpcEmployeeId), beforeTickets);

    const saved = await saveRpc(2);
    assert.equal(saved.status, 200);
    const persisted = await readState(db, rpcEmployeeId);
    assertStoredMetadata(persisted, 1, 2);
    assert.equal(persisted.encoded_hash, encodedHash);
    assert.equal(saved.data, Number(persisted.pin_version));
    const afterTickets = await readTickets(db, rpcEmployeeId);
    assert.equal(afterTickets.length, 1);
    assert.equal(afterTickets[0].id, ticketId);
    assert.equal(afterTickets[0].consumed_in_window, true);
  } finally {
    await db.end();
  }
}

let passed = false;
try {
  await run();
  passed = true;
} catch {
  process.exitCode = 1;
}
process.stdout.write(JSON.stringify({ checks: [{ criterion_id: 'SEC-PIN-AC05', index: 0, passed }] }) + '\n');
