import { randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

const path = '/terminal/operations';
const type = 'jg_reference_check';
const command = { kind: 'reference_check', v: 1 };

async function device() {
  const owner = await createUser();
  const user = await createUser();
  const terminalId = randomUUID();
  await sql('update auth.users set is_anonymous = true where id = $1', [user.id]);
  await sql(`insert into public.terminals (id, name, auth_user_id, active, created_by, activated_at)
    values ($1, $2, $3, true, $4, now())`, [terminalId, `Operation test ${terminalId}`, user.id, owner.id]);

  async function session() {
    const token = await login(user.email);
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    const sessionId: string = claims.session_id;
    await sql(`insert into jg_private.terminal_sessions (session_id, terminal_id, auth_user_id)
      values ($1, $2, $3)`, [sessionId, terminalId, user.id]);
    return { token, sessionId, claims };
  }

  return { terminalId, session, ownerToken: await login(owner.email), ...await session() };
}

test('[API-TERM-OPERATIONS-AC01] catalog exposes only the technical reference check to a terminal session', async () => {
  const terminal = await device();
  const result = await api('GET', path, terminal.token);
  expect(result.status).toBe(200);
  expect(result.body.items).toEqual(expect.arrayContaining([{
    type, name: 'Verificação de referência',
    description: 'Verificação técnica da autorização do terminal, sem alteração de estoque.',
  }, expect.objectContaining({ type: 'jg_stock_receipt' }), expect.objectContaining({ type: 'jg_stock_withdrawal' }),
    expect.objectContaining({ type: 'jg_stock_transfer' }), expect.objectContaining({ type: 'jg_stock_correction' })]));
  expect((await api('GET', path)).status).toBe(401);
  expect((await api('GET', path, terminal.ownerToken)).status).toBe(401);
});

test('[API-TERM-OPERATIONS-AC02] prepare persists only the server command for the authenticated terminal and session', async () => {
  const terminal = await device();
  const key = randomUUID();
  const body = { type, idempotencyKey: key };
  expect((await api('POST', path + '/prepare', terminal.token, { ...body, type: 'stock' })).status).toBe(400);
  expect((await api('POST', path + '/prepare', terminal.token, { ...body, idempotencyKey: 'bad' })).status).toBe(400);
  expect((await api('POST', path + '/prepare', terminal.ownerToken, body)).status).toBe(401);
  const result = await api('POST', path + '/prepare', terminal.token, { ...body, command: { kind: 'stock' } });
  expect(result.status).toBe(200);
  const rows = await sql(`select id, terminal_id, session_id, operation_type, state, command, result
    from public.operation_requests where terminal_id = $1 and idempotency_key = $2`, [terminal.terminalId, key]);
  expect(rows).toEqual([{
    id: result.body.operationId, terminal_id: terminal.terminalId, session_id: terminal.sessionId,
    operation_type: type, state: 'prepared', command, result: null,
  }]);
  expect(result.body).toEqual({ operationId: rows[0].id });
  await sql('update jg_private.terminal_sessions set revoked_at = now() where session_id = $1', [terminal.sessionId]);
  expect((await api('POST', path + '/prepare', terminal.token, body)).status).toBe(401);
});

test('[API-TERM-OPERATIONS-AC03] concurrent prepare and replay return one ID and write one audit event', async () => {
  const terminal = await device();
  const body = { type, idempotencyKey: randomUUID() };
  const prepare = () => api('POST', path + '/prepare', terminal.token, body);
  const results = await Promise.all([prepare(), prepare(), prepare()]);
  const operationId = results[0].body.operationId;
  for (const result of [...results, await prepare()]) {
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ operationId });
  }
  const events = await sql(`select operation_id from public.audit_events
    where operation_id = $1 and event_type = 'operation_prepared'`, [operationId]);
  expect(events).toEqual([{ operation_id: operationId }]);

  const second = await terminal.session();
  expect((await api('GET', path, second.token)).status).toBe(200);
  const conflict = await api('POST', path + '/prepare', second.token, body);
  expect(conflict.status).toBe(409);
  expect(conflict.text).not.toContain(operationId);

  const legacyKey = randomUUID();
  await sql(`insert into public.operation_requests
    (terminal_id, session_id, operation_type, idempotency_key, command, command_hash)
    values ($1, $2, $3, $4, '{"kind":"legacy"}', jg_private.command_hash($3, '{"kind":"legacy"}'))`,
  [terminal.terminalId, terminal.sessionId, type, legacyKey]);
  expect((await api('POST', path + '/prepare', terminal.token, { type, idempotencyKey: legacyKey })).status).toBe(409);
});

test('[API-TERM-OPERATIONS-AC04] direct RPC checks terminal identity and rejects arbitrary commands and types', async () => {
  const terminal = await device();
  const roleCheck = await sql(`select has_function_privilege('anon',
    'public.jg_prepare_operation(text,uuid,jsonb,uuid)', 'EXECUTE') as allowed`);
  expect(roleCheck).toEqual([{ allowed: false }]);

  const direct = (operationType: string, payload: object, claims = terminal.claims) => sql(`
    with jwt as materialized (select set_config('request.jwt.claims', $1, true) as claims)
    select public.jg_prepare_operation($2, $3, $4, $5) from jwt where claims is not null`,
  [JSON.stringify(claims), operationType, randomUUID(), JSON.stringify(payload), randomUUID()]);
  await expect(direct('stock', command)).rejects.toMatchObject({ code: 'PT400' });
  await expect(direct(type, { ...command, extra: true })).rejects.toMatchObject({ code: 'PT400' });
  await expect(direct(type, command, { ...terminal.claims, is_anonymous: false })).rejects.toMatchObject({ code: 'PT401' });
  expect(await sql('select id from public.operation_requests where terminal_id = $1', [terminal.terminalId])).toEqual([]);
});
