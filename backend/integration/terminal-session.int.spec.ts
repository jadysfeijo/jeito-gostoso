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

async function enroll(token: string) {
  const name = `Terminal ${randomBytes(16).toString('hex')}`;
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
