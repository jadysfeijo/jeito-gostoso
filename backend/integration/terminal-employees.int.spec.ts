import { api, createUser, login, sql } from './fixture';

const path = '/terminal/employees';

async function terminalSession() {
  const owner = await createUser();
  const device = await createUser();
  await sql('update auth.users set is_anonymous = true where id = $1', [device.id]);
  const token = await login(device.email);
  const { session_id: sessionId } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  await sql(`with terminal as (
    insert into public.terminals(name, created_by, auth_user_id, active, activated_at)
    values ($1, $2, $3, true, now()) returning id
  )
  insert into jg_private.terminal_sessions(session_id, terminal_id, auth_user_id)
    select $4, id, $3 from terminal`, [`Picker ${device.id}`, owner.id, device.id, sessionId]);
  return { owner, device, token, sessionId };
}

test('[API-TERM-EMPLOYEES-AC01] [API-TERM-EMPLOYEES-AC03] [API-TERM-EMPLOYEES-AC04] returns only eligible operators, in pt-BR order, with the current PIN flag', async () => {
  const { device, token } = await terminalSession();
  const hash = 'synthetic-credential-never-returned';
  async function employee(name: string, roles: string[], active = true, pinVersion?: number) {
    const displayName = `${name} ${device.id}`;
    const [{ id }] = await sql<{ id: string }>(
      'insert into public.employees(display_name, active, credential_version) values ($1, $2, 2) returning id',
      [displayName, active],
    );
    await sql(`insert into public.employee_roles(employee_id, role)
      select $1, role from unnest($2::public.jg_employee_role[]) as roles(role)`, [id, roles]);
    if (pinVersion !== undefined) {
      await sql(`insert into jg_private.employee_credentials
        (employee_id, encoded_hash, algorithm, parameters, pepper_version, credential_version)
        values ($1, $2, 'argon2id', '{}', 1, $3)`, [id, hash, pinVersion]);
    }
    return { id, displayName, hasPin: pinVersion === 2 };
  }

  const zoe = await employee('Zoe', ['operator'], true, 1);
  const alvaro = await employee('Álvaro', ['operator', 'administrator'], true, 2);
  const bruna = await employee('Bruna', ['operator']);
  const excluded = [
    await employee('Inativo', ['operator'], false, 2),
    await employee('Administrador', ['administrator'], true, 2),
    await employee('Estoque', ['stock_manager']),
    await employee('Sem papel', []),
  ];

  const result = await api('GET', path, token);
  expect(result.status).toBe(200);
  expect(result.headers.get('cache-control')).toBe('no-store');
  expect(Object.keys(result.body)).toEqual(['items']);
  for (const item of result.body.items) {
    expect(item).toEqual({ id: expect.any(String), displayName: expect.any(String), hasPin: expect.any(Boolean) });
  }
  expect(result.body.items.filter((item: { displayName: string }) => item.displayName.endsWith(device.id)))
    .toEqual([alvaro, bruna, zoe]);
  for (const { id } of excluded) expect(result.text).not.toContain(id);
  expect(result.text).not.toContain(hash);
});

test('[API-TERM-EMPLOYEES-AC02] [API-TERM-EMPLOYEES-AC04] requires the linked device session and rejects it after revocation', async () => {
  const { owner, device, token, sessionId } = await terminalSession();
  for (const deniedToken of [undefined, 'invalid', await login(owner.email), await login(device.email)]) {
    expect((await api('GET', path, deniedToken)).status).toBe(401);
  }
  expect((await api('GET', path, token)).status).toBe(200);

  await sql('update jg_private.terminal_sessions set revoked_at = now() where session_id = $1', [sessionId]);
  const revoked = await api('GET', path, token);
  expect(revoked.status).toBe(401);
  expect(revoked.body).not.toHaveProperty('items');
  const claims = Buffer.from(token.split('.')[1], 'base64url').toString('utf8');
  await expect(sql(`with caller as materialized (select set_config('request.jwt.claims', $1, true) as claims)
    select case when claims is not null then public.jg_employee_picker() end from caller`, [claims]))
    .rejects.toMatchObject({ code: '42501' });
});

test('[API-CAT-TERM-PRESENTATIONS-AC04] link purpose includes active stock managers and administrators without exposing credentials', async () => {
  const { token, device } = await terminalSession();
  async function employee(name: string, role: string, active = true) {
    const displayName = `${name} ${device.id}`;
    const [{ id }] = await sql<{ id: string }>('insert into public.employees(display_name, active) values ($1,$2) returning id', [displayName, active]);
    await sql('insert into public.employee_roles(employee_id, role) values ($1,$2)', [id, role]);
    return { id, displayName };
  }
  const operator = await employee('Operador', 'operator');
  const manager = await employee('Gestor', 'stock_manager');
  const administrator = await employee('Administrador', 'administrator');
  const inactive = await employee('Inativo', 'administrator', false);

  const defaultResult = await api('GET', path, token);
  expect(defaultResult.body.items.map((item: { id: string }) => item.id)).toContain(operator.id);
  expect(defaultResult.body.items.map((item: { id: string }) => item.id)).not.toEqual(expect.arrayContaining([manager.id, administrator.id]));

  const result = await api('GET', `${path}?purpose=catalog_link_barcode`, token);
  expect(result.status).toBe(200);
  expect(result.body.items).toEqual(expect.arrayContaining([
    { id: manager.id, displayName: manager.displayName, hasPin: false },
    { id: administrator.id, displayName: administrator.displayName, hasPin: false },
    { id: operator.id, displayName: operator.displayName, hasPin: false },
  ]));
  expect(result.body.items.map((item: { id: string }) => item.id)).not.toContain(inactive.id);
  expect(result.text).not.toMatch(/credential|hash|encoded_hash/i);
});

test('[OQ-M3-01] stock purpose lists every active employee with a terminal role once, with the PIN flag, and excludes employees without a role', async () => {
  const { token, device } = await terminalSession();
  async function employee(name: string, roles: string[], active = true, withPin = false) {
    const displayName = `${name} ${device.id}`;
    const [{ id }] = await sql<{ id: string }>(
      'insert into public.employees(display_name, active, credential_version) values ($1, $2, 1) returning id',
      [displayName, active],
    );
    await sql(`insert into public.employee_roles(employee_id, role)
      select $1, role from unnest($2::public.jg_employee_role[]) as roles(role)`, [id, roles]);
    if (withPin) {
      await sql(`insert into jg_private.employee_credentials
        (employee_id, encoded_hash, algorithm, parameters, pepper_version, credential_version)
        values ($1, 'synthetic-stock-picker-hash', 'argon2id', '{}', 1, 1)`, [id]);
    }
    return { id, displayName, hasPin: withPin };
  }
  const operator = await employee('Carla', ['operator'], true, true);
  const manager = await employee('Bruno', ['stock_manager']);
  const multi = await employee('Ana', ['operator', 'stock_manager', 'administrator'], true, true);
  const noRole = await employee('Sem papel', []);
  const inactive = await employee('Inativo', ['operator'], false, true);

  const result = await api('GET', `${path}?purpose=stock`, token);
  expect(result.status).toBe(200);
  expect(result.headers.get('cache-control')).toBe('no-store');
  const mine = result.body.items.filter((item: { displayName: string }) => item.displayName.endsWith(device.id));
  expect(mine).toEqual([multi, manager, operator]);
  const ids = result.body.items.map((item: { id: string }) => item.id);
  expect(ids).not.toContain(noRole.id);
  expect(ids).not.toContain(inactive.id);
  expect(result.text).not.toContain('synthetic-stock-picker-hash');

  const invalid = await api('GET', `${path}?purpose=everyone`, token);
  expect(invalid.status).toBe(400);
  expect((await api('GET', `${path}?purpose=stock`, undefined)).status).toBe(401);
});
