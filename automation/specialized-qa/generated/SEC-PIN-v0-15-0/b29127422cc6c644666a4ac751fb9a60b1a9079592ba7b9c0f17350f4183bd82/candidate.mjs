import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import pg from 'pg';

async function verifyAttemptCeiling() {
  const { QA_SUPABASE_URL, QA_SERVICE_KEY, QA_DB_URL } = process.env;
  assert.equal(QA_SUPABASE_URL, 'http://qa-supabase:8000');
  assert.ok(QA_SERVICE_KEY);
  const database = new URL(QA_DB_URL);
  assert.equal(database.protocol, 'postgresql:');
  assert.equal(database.host, 'qa-db:5432');
  assert.equal(database.pathname, '/postgres');
  assert.equal(database.search, '');
  assert.equal(database.hash, '');

  const scopes = ['employee', 'origin', 'terminal'];
  const hashes = scopes.map(() => randomBytes(32).toString('hex'));
  assert.equal(new Set(hashes).size, scopes.length);
  const payload = JSON.stringify(Object.fromEntries(
    scopes.map((scope, index) => [`p_${scope}_hash`, hashes[index]]),
  ));
  const headers = { apikey: QA_SERVICE_KEY, 'content-type': 'application/json' };
  if (!QA_SERVICE_KEY.startsWith('sb_')) {
    headers.authorization = `Bearer ${QA_SERVICE_KEY}`;
  }

  async function admit() {
    const response = await fetch(`${QA_SUPABASE_URL}/rest/v1/rpc/jg_admit_pin_attempt`, {
      method: 'POST',
      headers,
      body: payload,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, 200);
    const rows = await response.json();
    assert.ok(Array.isArray(rows));
    assert.equal(rows.length, 1);
    return rows[0];
  }

  const db = new pg.Client({
    connectionString: database.href,
    connectionTimeoutMillis: 10000,
    query_timeout: 10000,
  });

  async function readState(deadline = null, originalWindow = null) {
    const { rows } = await db.query(`
      SELECT scope, subject_hash, attempt_count, failure_count, block_level,
             window_started_at::text AS window_started_at,
             blocked_until::text AS blocked_until,
             blocked_until = $3::timestamptz AS matches_deadline,
             blocked_until > statement_timestamp() AS block_active,
             blocked_until = window_started_at + interval '15 minutes' AS initial_block_duration,
             window_started_at > $4::timestamptz
               AND window_started_at < $4::timestamptz + interval '15 minutes' AS transitioned_in_window
      FROM jg_private.pin_attempts
      WHERE (scope, subject_hash) IN (
        SELECT * FROM unnest($1::text[], $2::text[])
      )
      ORDER BY scope COLLATE "C"
    `, [scopes, hashes, deadline, originalWindow]);
    return rows;
  }

  function assertScopes(rows) {
    assert.deepEqual(rows.map(row => row.scope), scopes);
    assert.deepEqual(rows.map(row => row.subject_hash), hashes);
  }

  db.on('error', () => { process.exitCode = 1; });
  try {
    await db.connect();
    assert.deepEqual(await readState(), []);

    let originalWindow;
    for (let count = 1; count <= 9; count += 1) {
      const result = await admit();
      assert.equal(result.admitted, true);
      assert.equal(result.blocked_until_at, null);

      const rows = await readState();
      assertScopes(rows);
      if (count === 1) originalWindow = rows[0].window_started_at;
      for (const row of rows) {
        assert.equal(row.attempt_count, count);
        assert.equal(row.failure_count, 0);
        assert.equal(row.block_level, 0);
        assert.equal(row.blocked_until, null);
        assert.equal(row.window_started_at, originalWindow);
      }
    }

    const tenth = await admit();
    assert.equal(tenth.admitted, false);
    const deadline = tenth.blocked_until_at;
    assert.equal(typeof deadline, 'string');
    assert.ok(Number.isFinite(Date.parse(deadline)));

    const blocked = await readState(deadline, originalWindow);
    assertScopes(blocked);
    for (const row of blocked) {
      assert.equal(row.attempt_count, 0);
      assert.equal(row.failure_count, 0);
      assert.equal(row.block_level, 1);
      assert.equal(row.matches_deadline, true);
      assert.equal(row.block_active, true);
      assert.equal(row.initial_block_duration, true);
      assert.equal(row.transitioned_in_window, true);
    }

    for (let retry = 0; retry < 3; retry += 1) {
      const result = await admit();
      assert.equal(result.admitted, false);
      assert.equal(result.blocked_until_at, deadline);
      assert.deepEqual(await readState(deadline, originalWindow), blocked);
    }
  } finally {
    await db.end();
  }
}

let passed = false;
try {
  await verifyAttemptCeiling();
  passed = process.exitCode !== 1;
} catch {
  process.exitCode = 1;
}
process.stdout.write(`${JSON.stringify({
  checks: [{ criterion_id: 'SEC-PIN-AC03', index: 0, passed }],
})}\n`);
