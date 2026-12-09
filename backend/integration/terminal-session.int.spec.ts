import { createHash, randomBytes } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

const adminPath = '/admin/terminals';
const activatePath = '/terminal/activate';
const mePath = '/terminal/me';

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
    select granted.user_id, employee.id from granted cross join employee`, [user.id, `Session admin ${user.id}`]);
  return { ...user, token: await login(user.email) };
}

async function device() {
  const user = await createUser();
  await sql('update auth.users set is_anonymous = true where id = $1', [user.id]);
  return { ...user, token: await login(user.email) };
}

async function enroll(token: string, name = `Terminal ${randomBytes(16).toString('hex')}`) {
  const response = await api('POST', adminPath, token, { name });
  expect(response.status).toBe(201);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.body).toEqual({
    terminalId: expect.any(String), activationCode: expect.stringMatching(/^[0-9a-f]{64}$/), expiresAt: expect.any(String),
  });
  return { name, terminalId: response.body.terminalId as string, code: response.body.activationCode as string,
    expiresAt: response.body.expiresAt as string };
}

test('[API-TERM-SESSION-AC01] issues the code only on administrator creation and stores its hash', async () => {
  const owner = await admin();
  const anonymous = await device();
  expect((await api('POST', adminPath, anonymous.token, { name: 'Unauthorized terminal' })).status).toBe(403);
  const { terminalId, code, name, expiresAt } = await enroll(owner.token);
  const rows = await sql('select token_hash, expires_at from jg_private.terminal_enrollments where terminal_id = $1', [terminalId]);
  expect(rows).toEqual([{ token_hash: createHash('sha256').update(code).digest('hex'), expires_at: new Date(expiresAt) }]);
  expect(await sql(`select has_function_privilege('authenticated', 'public.jg_admin_create_terminal_enrollment(uuid,uuid)', 'EXECUTE') as allowed`))
    .toEqual([{ allowed: false }]);
  const detail = await api('GET', `${adminPath}/${terminalId}`, owner.token);
  expect(detail.body).toEqual({ id: terminalId, name, status: 'awaiting_activation' });
  expect((await api('GET', adminPath, owner.token)).text).not.toContain(code);
  const manual = await api('POST', activatePath, anonymous.token, { code: code.toUpperCase() });
  expect(manual.status).toBe(200);
  expect(manual.body).toEqual({ terminalId, name });
});

test('[API-TERM-SESSION-AC02] [API-TERM-SESSION-AC03] [API-TERM-SESSION-AC04] persists only the redeemed device session and enforces revocation', async () => {
  const owner = await admin();
  const terminal = await enroll(owner.token);
  const client = await device();
  const body = { code: terminal.code };
  expect((await api('POST', activatePath, owner.token, body)).status).toBe(401);
  expect((await api('GET', mePath, client.token)).status).toBe(401);
  const redeemed = await api('POST', activatePath, client.token, body);
  expect(redeemed.status).toBe(200);
  expect(redeemed.body).toEqual({ terminalId: terminal.terminalId, name: terminal.name });

  const { session_id: sessionId } = JSON.parse(Buffer.from(client.token.split('.')[1], 'base64url').toString());
  const mapping = { terminalId: terminal.terminalId, sessionId };
  expect(await sql('select session_id, auth_user_id from jg_private.terminal_sessions where terminal_id = $1', [terminal.terminalId]))
    .toEqual([{ session_id: sessionId, auth_user_id: client.id }]);
  const resumed = await api('GET', mePath, client.token);
  expect(resumed.status).toBe(200);
  expect(resumed.body).toEqual(mapping);
  expect((await api('GET', mePath, await login(client.email))).status).toBe(401);

  const claims = Buffer.from(owner.token.split('.')[1], 'base64url').toString();
  await sql(`with caller as materialized (select set_config('request.jwt.claims', $1, true))
    select public.jg_admin_revoke_terminal_session($2, gen_random_uuid()) from caller`, [claims, sessionId]);
  expect((await api('GET', mePath, client.token)).status).toBe(401);
  expect((await api('POST', activatePath, client.token, body)).status).toBe(409);
});

test('[API-TERM-SESSION-AC03] [API-TERM-SESSION-AC04] admits one concurrent redemption and gives uniform errors for unavailable codes', async () => {
  const owner = await admin();
  const terminal = await enroll(owner.token);
  const [a, b] = await Promise.all([device(), device()]);
  const outcomes = await Promise.all([a, b].map(x => api('POST', activatePath, x.token, { code: terminal.code })));
  expect(outcomes.map(x => x.status).sort()).toEqual([200, 409]);
  const winner = outcomes.findIndex(x => x.status === 200);
  expect((await api('GET', mePath, [a, b][winner].token)).status).toBe(200);
  expect((await api('GET', mePath, [a, b][1 - winner].token)).status).toBe(401);

  const expired = await enroll(owner.token);
  await sql("update jg_private.terminal_enrollments set created_at = now() - interval '1 hour', expires_at = now() - interval '59 minutes' where terminal_id = $1", [expired.terminalId]);
  const revoked = await enroll(owner.token);
  expect((await api('DELETE', `${adminPath}/${revoked.terminalId}`, owner.token)).status).toBe(200);
  for (const code of [terminal.code, expired.code, revoked.code, randomBytes(32).toString('hex')]) {
    const result = await api('POST', activatePath, b.token, { code });
    expect(result.status).toBe(409);
    expect(result.body).toEqual(outcomes[1 - winner].body);
  }
  expect((await api('POST', activatePath, b.token, { code: 'invalid' })).status).toBe(400);
  expect((await api('POST', activatePath, 'invalid', { code: expired.code })).status).toBe(401);
  expect((await api('POST', activatePath, undefined, { code: expired.code })).status).toBe(401);

  const additional = await enroll(owner.token);
  expect((await api('POST', activatePath, [a, b][winner].token, { code: additional.code })).status).toBe(409);
  expect((await api('POST', activatePath, [a, b][1 - winner].token, { code: additional.code })).status).toBe(200);
  expect((await api('DELETE', `${adminPath}/${terminal.terminalId}`, owner.token)).status).toBe(200);
  expect((await api('GET', mePath, [a, b][winner].token)).status).toBe(401);
});

test('[API-TERM-ACTIVATION-AC01] restricts disclosure to administrator creation', async () => {
  const owner = await admin();
  const outsider = await createUser();
  const name = `Private terminal ${outsider.id}`;
  expect((await api('POST', adminPath, undefined, { name })).status).toBe(401);
  expect((await api('POST', adminPath, await login(outsider.email), { name })).status).toBe(403);
  expect(await sql('select id from public.terminals where name = $1', [name])).toEqual([]);

  const terminal = await enroll(owner.token);
  const detail = await api('GET', `${adminPath}/${terminal.terminalId}`, owner.token);
  expect(detail.status).toBe(200);
  expect(detail.body).toEqual({ id: terminal.terminalId, name: terminal.name, status: 'awaiting_activation' });
  const list = await api('GET', `${adminPath}?search=${encodeURIComponent(terminal.name)}`, owner.token);
  expect(list.status).toBe(200);
  expect(list.body).toEqual({ items: [detail.body] });
});

test('[API-TERM-ACTIVATION-AC02] activation accepts the raw issued hex and rejects display formatting and wrappers', async () => {
  const owner = await admin();
  const terminal = await enroll(owner.token);
  const client = await device();
  const { code } = terminal;
  const groups = code.match(/.{8}/g)!;
  for (const payload of [
    [code],
    { code },
    code.slice(0, -1) + '\n',
    groups.join(' '),
    groups.join('-'),
    `https://example.invalid/activate?code=${code}`,
    `data:text/plain,${code}`,
    JSON.stringify({ code, terminalId: terminal.terminalId }),
  ]) {
    const result = await api('POST', activatePath, client.token, { code: payload });
    expect(result.status).toBe(400);
    expect(result.text).not.toContain(code);
  }
  const alteredCode = (code.startsWith('0') ? '1' : '0') + code.slice(1);
  const altered = await api('POST', activatePath, client.token, { code: alteredCode });
  expect(altered.status).toBe(409);
  expect(altered.text).not.toContain(alteredCode);
  expect((await api('GET', mePath, client.token)).status).toBe(401);
  expect(await sql('select used_at from jg_private.terminal_enrollments where terminal_id = $1', [terminal.terminalId]))
    .toEqual([{ used_at: null }]);

  const result = await api('POST', activatePath, client.token, { code });
  expect(result.status).toBe(200);
  expect(result.body).toEqual({ terminalId: terminal.terminalId, name: terminal.name });
});

test('[API-TERM-ACTIVATION-AC03] API marks issuance no-store and omits the code from subsequent reads and audit data', async () => {
  const owner = await admin();
  const name = `Cache contract ${owner.id}`;
  const issuance = await api('POST', adminPath, owner.token, { name });
  expect(issuance.status).toBe(201);
  expect(issuance.headers.get('cache-control')).toBe('no-store');
  const { terminalId, activationCode } = issuance.body;
  const client = await device();
  const detailPath = `${adminPath}/${terminalId}`;
  const listPath = `${adminPath}?search=${encodeURIComponent(name)}`;

  async function expectMetadataOnly(status: string, token: string) {
    const metadata = { id: terminalId, name, status };
    const detail = await api('GET', detailPath, token);
    const list = await api('GET', listPath, token);
    expect(detail.status).toBe(200);
    expect(detail.body).toEqual(metadata);
    expect(list.status).toBe(200);
    expect(list.body).toEqual({ items: [metadata] });
  }

  await expectMetadataOnly('awaiting_activation', owner.token);
  const denied = await api('GET', detailPath, client.token);
  expect(denied.status).toBe(403);
  expect(denied.text).not.toContain(activationCode);

  const redeemed = await api('POST', activatePath, client.token, { code: activationCode });
  expect(redeemed.status).toBe(200);
  expect(redeemed.text).not.toContain(activationCode);
  await expectMetadataOnly('active', await login(owner.email));
  const resumed = await api('GET', mePath, client.token);
  expect(resumed.status).toBe(200);
  expect(resumed.body).toEqual({ terminalId, sessionId: expect.any(String) });
  expect(resumed.text).not.toContain(activationCode);
  const replay = await api('POST', activatePath, client.token, { code: activationCode });
  expect(replay.status).toBe(409);
  expect(replay.text).not.toContain(activationCode);

  const audit = await sql('select event_type, details from public.audit_events where terminal_id = $1', [terminalId]);
  expect(audit).toEqual(expect.arrayContaining([expect.objectContaining({ event_type: 'terminal_enrollment_created' })]));
  expect(JSON.stringify(audit)).not.toContain(activationCode);
});

test('[API-TERM-ACTIVATION-AC04] creates concurrent terminals with distinct codes, each stored only as a hash for 15 minutes', async () => {
  const owner = await admin();
  const terminals = await Promise.all([enroll(owner.token), enroll(owner.token)]);
  expect(new Set(terminals.map(terminal => terminal.terminalId)).size).toBe(2);
  expect(new Set(terminals.map(terminal => terminal.code)).size).toBe(2);
  for (const terminal of terminals) {
    expect(await sql(`select token_hash, expires_at, expires_at - created_at = interval '15 minutes' as ttl_matches
      from jg_private.terminal_enrollments where terminal_id = $1`, [terminal.terminalId])).toEqual([{
      token_hash: createHash('sha256').update(terminal.code).digest('hex'),
      expires_at: new Date(terminal.expiresAt),
      ttl_matches: true,
    }]);
    const audit = await sql('select details from public.audit_events where terminal_id = $1', [terminal.terminalId]);
    expect(JSON.stringify(audit)).not.toContain(terminal.code);
  }
});

test('[API-TERM-ACTIVATION-AC04] denies direct RPCs and rejects concurrent internal reissuance after expiry', async () => {
  const owner = await admin();
  const terminal = await enroll(owner.token);
  const claims = Buffer.from(owner.token.split('.')[1], 'base64url').toString();
  await expect(sql(`set role authenticated;
    select public.jg_admin_create_terminal_enrollment(null, null)`)).rejects.toMatchObject({ code: '42501' });
  await expect(sql(`set role authenticated;
    select public.jg_admin_create_terminal(null, null)`)).rejects.toMatchObject({ code: '42501' });

  await sql(`update jg_private.terminal_enrollments
    set created_at = now() - interval '16 minutes', expires_at = now() - interval '1 minute'
    where terminal_id = $1`, [terminal.terminalId]);
  const reissue = () => sql(`with caller as materialized (select set_config('request.jwt.claims', $1, true))
    select public.jg_admin_create_terminal_enrollment($2, gen_random_uuid()) from caller`, [claims, terminal.terminalId]);
  await Promise.all([reissue(), reissue()].map(attempt => expect(attempt).rejects.toMatchObject({ code: 'PT409' })));
  expect(await sql('select token_hash, used_at from jg_private.terminal_enrollments where terminal_id = $1', [terminal.terminalId]))
    .toEqual([{ token_hash: createHash('sha256').update(terminal.code).digest('hex'), used_at: null }]);

  expect((await api('DELETE', `${adminPath}/${terminal.terminalId}`, owner.token)).status).toBe(200);
  await expect(reissue()).rejects.toMatchObject({ code: 'PT409' });
  const replacement = await enroll(owner.token, terminal.name);
  expect(replacement.terminalId).not.toBe(terminal.terminalId);
  expect(replacement.code).not.toBe(terminal.code);
  const client = await device();
  expect((await api('POST', activatePath, client.token, { code: terminal.code })).status).toBe(409);
  expect((await api('POST', activatePath, client.token, { code: replacement.code })).status).toBe(200);

  await expect(sql(`with caller as materialized (select set_config('request.jwt.claims', $1, true))
    select public.jg_admin_create_terminal_enrollment($2, gen_random_uuid()) from caller`, [claims, replacement.terminalId]))
    .rejects.toMatchObject({ code: 'PT409' });
  const consumed = await sql('select token_hash, used_at from jg_private.terminal_enrollments where terminal_id = $1',
    [replacement.terminalId]);
  expect(consumed).toEqual([{
    token_hash: createHash('sha256').update(replacement.code).digest('hex'),
    used_at: expect.any(Date),
  }]);
});

test('[API-TERM-ACTIVATION-AC04] rolls back terminal, invitation and audit when enrollment fails', async () => {
  const owner = await admin();
  const name = `Rollback terminal ${owner.id}`;
  const trigger = `it_enrollment_${randomBytes(12).toString('hex')}`;
  // Fail at the final audit insert, after the terminal and invitation inserts.
  await sql(`
    create function public.${trigger}() returns trigger language plpgsql as $$
    begin
      raise exception 'Injected enrollment audit failure';
    end;
    $$;
    create trigger ${trigger} before insert on public.audit_events for each row
      when (new.event_type = 'terminal_enrollment_created' and new.admin_user_id = '${owner.id}'::uuid)
      execute function public.${trigger}();
  `);
  try {
    const failed = await api('POST', adminPath, owner.token, { name });
    expect(failed.status).toBe(503);
    expect(failed.body.message).toBe('Database operation failed');
    expect(await sql('select id from public.terminals where created_by = $1', [owner.id])).toEqual([]);
    expect(await sql('select id from jg_private.terminal_enrollments where created_by = $1', [owner.id])).toEqual([]);
    expect(await sql('select id from public.audit_events where admin_user_id = $1', [owner.id])).toEqual([]);
  } finally {
    await sql(`drop trigger ${trigger} on public.audit_events; drop function public.${trigger}()`);
  }
});

test('[API-TERM-ACTIVATION-AC04] serializes competing first invitations for a terminal', async () => {
  const owner = await admin();
  const claims = Buffer.from(owner.token.split('.')[1], 'base64url').toString();
  const [{ id }] = await sql('insert into public.terminals(name, created_by) values ($1, $2) returning id',
    [`Concurrent enrollment ${owner.id}`, owner.id]);
  const issue = () => sql<{ code: string }>(`with caller as materialized (select set_config('request.jwt.claims', $1, true))
    select public.jg_admin_create_terminal_enrollment($2, gen_random_uuid()) as code from caller`, [claims, id]);
  const outcomes = await Promise.allSettled([issue(), issue()]);
  const successes = outcomes.filter(outcome => outcome.status === 'fulfilled');
  const failures = outcomes.filter(outcome => outcome.status === 'rejected');
  expect(successes).toHaveLength(1);
  expect(failures.map(outcome => outcome.reason.code)).toEqual(['PT409']);
  const [{ code }] = successes[0].value;
  expect(await sql('select token_hash from jg_private.terminal_enrollments where terminal_id = $1', [id]))
    .toEqual([{ token_hash: createHash('sha256').update(code).digest('hex') }]);
});
