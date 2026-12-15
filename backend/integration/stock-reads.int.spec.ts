import { randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

async function terminal() {
  const owner = await createUser();
  const device = await createUser();
  await sql('update auth.users set is_anonymous=true where id=$1', [device.id]);
  const token = await login(device.email);
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  const terminalId = randomUUID();
  await sql(`with t as (insert into public.terminals(id,name,auth_user_id,active,created_by,activated_at)
    values ($1,$2,$3,true,$4,now()) returning id,auth_user_id)
    insert into jg_private.terminal_sessions(session_id,terminal_id,auth_user_id)
    select $5,id,auth_user_id from t`, [terminalId, `Stock reads ${terminalId}`, device.id, owner.id, claims.session_id]);
  return { token, terminalId, sessionId: claims.session_id as string };
}

async function catalog(mode: 'bulk' | 'package') {
  const name = `Read product ${randomUUID()}`;
  const product = await sql<{ id: string }>(`insert into public.products(name,base_unit,control_mode,storage_type)
    values ($1,'g',$2,'dry') returning id`, [name, mode]);
  const presentation = await sql<{ id: string }>(`insert into public.product_presentations(product_id,description,kind,default_content)
    values ($1,'Read presentation','unit',10) returning id`, [product[0].id]);
  return { productId: product[0].id, presentationId: presentation[0].id, name };
}

test('[API-STOCK-TERMINAL-READS-AC01] returns base-unit product balance by location and BULK lots', async () => {
  const device = await terminal();
  const catalogRow = await catalog('bulk');
  const locations = await sql<{ id: string; name: string }>(`insert into public.storage_locations(name,storage_type)
    values ($1,'dry'),($2,'dry') returning id,name`, [`Read location A ${randomUUID()}`, `Read location B ${randomUUID()}`]);
  await sql(`insert into public.stock_lots(product_id,location_id,expiry_date,quantity) values
    ($1,$2,'2032-01-02',12),($1,$2,null,3),($1,$3,'2032-02-03',5)`, [catalogRow.productId, locations[0].id, locations[1].id]);
  const response = await api('GET', `/terminal/stock/products/${catalogRow.productId}`, device.token);
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.body).toMatchObject({ product: { id: catalogRow.productId, controlMode: 'bulk', baseUnit: 'g' }, totalQuantity: 20 });
  expect(response.body.locations).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: locations[0].id, quantity: 15 }),
    expect.objectContaining({ id: locations[1].id, quantity: 5 }),
  ]));
  expect(response.body.lots).toEqual(expect.arrayContaining([expect.objectContaining({ expiryDate: '2032-01-02', quantity: 12 })]));
  expect(response.body.packages).toEqual([]);
  expect(response.body).not.toHaveProperty('audit');
});

test('[API-STOCK-TERMINAL-READS-AC01] returns only in-stock PACKAGE packages in the base-unit balance', async () => {
  const device = await terminal();
  const catalogRow = await catalog('package');
  const locations = await sql<{ id: string; name: string }>(`insert into public.storage_locations(name,storage_type)
    values ($1,'dry'),($2,'dry') returning id,name`, [`Package read location A ${randomUUID()}`, `Package read location B ${randomUUID()}`]);
  const [employee] = await sql<{ id: string }>(`insert into public.employees(display_name) values ($1) returning id`, [`Package read employee ${randomUUID()}`]);
  const packages = await sql<{ code: string; status: string }>(`insert into public.stock_packages
    (product_id,presentation_id,location_id,quantity,expiry_date,status,received_by_employee) values
    ($1,$2,$3,250,'2032-05-06','in_stock',$5),
    ($1,$2,$4,100,'2032-06-07','in_stock',$5),
    ($1,$2,$3,999,'2032-07-08','withdrawn',$5)
    returning code,status`, [catalogRow.productId, catalogRow.presentationId, locations[0].id, locations[1].id, employee.id]);
  const [first, second, withdrawn] = packages;

  const response = await api('GET', `/terminal/stock/products/${catalogRow.productId}`, device.token);

  expect(response.status).toBe(200);
  expect(response.body).toMatchObject({ product: { id: catalogRow.productId, controlMode: 'package', baseUnit: 'g' }, totalQuantity: 350 });
  expect(response.body.locations).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: locations[0].id, quantity: 250 }),
    expect.objectContaining({ id: locations[1].id, quantity: 100 }),
  ]));
  expect(response.body.packages).toHaveLength(2);
  expect(response.body.packages).toEqual(expect.arrayContaining([
    expect.objectContaining({ code: first.code, status: 'in_stock', locationId: locations[0].id, quantity: 250, expiryDate: '2032-05-06' }),
    expect.objectContaining({ code: second.code, status: 'in_stock', locationId: locations[1].id, quantity: 100, expiryDate: '2032-06-07' }),
  ]));
  expect(response.body.packages).not.toEqual(expect.arrayContaining([expect.objectContaining({ code: withdrawn.code })]));
  expect(response.body.lots).toEqual([]);
});

test('[API-STOCK-TERMINAL-READS-AC02] lists only positive stock at a location and filters product name', async () => {
  const device = await terminal();
  const wanted = await catalog('bulk');
  const other = await catalog('bulk');
  const [place] = await sql<{ id: string }>(`insert into public.storage_locations(name,storage_type) values ($1,'dry') returning id`, [`Search location ${randomUUID()}`]);
  await sql(`insert into public.stock_lots(product_id,location_id,quantity) values ($1,$3,4),($2,$3,0)`, [wanted.productId, other.productId, place.id]);
  const response = await api('GET', `/terminal/stock/locations/${place.id}?q=${encodeURIComponent(wanted.name)}`, device.token);
  expect(response.status).toBe(200);
  expect(response.body.location.id).toBe(place.id);
  expect(response.body.items).toEqual([expect.objectContaining({ productId: wanted.productId, quantity: 4 })]);
});

test('[API-STOCK-TERMINAL-READS-AC03] returns PACKAGE status, location, quantity, expiry and the latest movement for label reprints', async () => {
  const device = await terminal();
  const catalogRow = await catalog('package');
  const [place] = await sql<{ id: string }>(`insert into public.storage_locations(name,storage_type) values ($1,'dry') returning id`, [`Package location ${randomUUID()}`]);
  const [employee] = await sql<{ id: string }>(`insert into public.employees(display_name) values ($1) returning id`, [`Read employee ${randomUUID()}`]);
  const [pkg] = await sql<{ id: string; code: string }>(`insert into public.stock_packages(product_id,presentation_id,location_id,quantity,expiry_date,received_by_employee)
    values ($1,$2,$3,250,'2032-05-06',$4) returning id,code`, [catalogRow.productId, catalogRow.presentationId, place.id, employee.id]);
  const movementAt = ['2032-05-01T10:00:00Z', '2032-05-02T11:30:00Z'];
  for (const createdAt of movementAt) {
    const operationId = randomUUID();
    await sql(`insert into public.operation_requests
      (id,terminal_id,session_id,operation_type,idempotency_key,command,command_hash)
      values ($1,$2,$3,'terminal_stock_read',$1,'{"kind":"terminal_stock_read"}',
        jg_private.command_hash('terminal_stock_read','{"kind":"terminal_stock_read"}'))`, [operationId, device.terminalId, device.sessionId]);
    const [movement] = await sql<{ id: string }>(`insert into public.stock_movements(kind,operation_id,employee_id,terminal_id,correlation_id,created_at)
      values ('receipt',$1,$2,$3,$4,$5) returning id`, [operationId, employee.id, device.terminalId, randomUUID(), createdAt]);
    await sql(`insert into public.stock_movement_items
      (movement_id,product_id,presentation_id,package_id,to_location_id,requested_quantity,applied_quantity,shortfall_quantity)
      values ($1,$2,$3,$4,$5,250,250,0)`, [movement.id, catalogRow.productId, catalogRow.presentationId, pkg.id, place.id]);
  }

  const response = await api('GET', `/terminal/stock/packages/${pkg.code}`, device.token);
  expect(response.status).toBe(200);
  expect(response.body).toMatchObject({ code: pkg.code, status: 'in_stock', quantity: 250, expiryDate: '2032-05-06', location: { id: place.id } });
  expect(new Date(response.body.lastMovementAt).toISOString()).toBe(movementAt[1].replace('Z', '.000Z'));
  expect((await api('GET', '/terminal/stock/packages/JG-999999', device.token)).status).toBe(404);
});

test('[API-STOCK-TERMINAL-READS-AC04] requires an active terminal and does not expose direct stock reads', async () => {
  expect((await api('GET', `/terminal/stock/packages/JG-999999`)).status).toBe(401);
  expect((await api('GET', `/terminal/stock/products/not-a-uuid`, 'invalid')).status).toBe(401);
  const device = await terminal();
  await sql('update public.terminals set active=false where id=$1', [device.terminalId]);
  expect((await api('GET', `/terminal/stock/packages/JG-999999`, device.token)).status).toBe(403);
  const privileges = await sql<{ insert_allowed: boolean; update_allowed: boolean; delete_allowed: boolean }>(`select
    has_table_privilege('authenticated','public.stock_lots','INSERT') insert_allowed,
    has_table_privilege('authenticated','public.stock_lots','UPDATE') update_allowed,
    has_table_privilege('authenticated','public.stock_lots','DELETE') delete_allowed`);
  expect(privileges).toEqual([{ insert_allowed: false, update_allowed: false, delete_allowed: false }]);
});
