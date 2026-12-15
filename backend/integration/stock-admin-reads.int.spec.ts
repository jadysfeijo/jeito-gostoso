import { randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

async function admin() {
  const user = await createUser();
  await sql(`with e as (insert into public.employees(display_name) values ($2) returning id), r as (insert into public.employee_roles(employee_id,role) select id,'administrator' from e), u as (insert into public.user_roles(user_id,role) values ($1,'administrator')) insert into public.admin_employee_links(user_id,employee_id) select $1,id from e`, [user.id, `Stock admin ${user.id}`]);
  return login(user.email);
}

const unique = (prefix: string) => `${prefix} ${randomUUID()}`;

test('[API-STOCK-ADMIN-READS-AC01] returns every stock status, lot/package detail, and applies stock filters', async () => {
  const token = await admin();
  const category = await api('POST', '/admin/catalog/categories', token, { name: unique('Stock category A') });
  const otherCategory = await api('POST', '/admin/catalog/categories', token, { name: unique('Stock category B') });
  const below = await api('POST', '/admin/catalog/products', token, { name: unique('Admin stock below minimum'), categoryId: category.body.id, baseUnit: 'g', controlMode: 'bulk', storageType: 'dry', minStock: 10 });
  const sufficient = await api('POST', '/admin/catalog/products', token, { name: unique('Admin stock sufficient'), categoryId: category.body.id, baseUnit: 'g', controlMode: 'bulk', storageType: 'dry', minStock: 10 });
  const empty = await api('POST', '/admin/catalog/products', token, { name: unique('Admin stock empty'), categoryId: otherCategory.body.id, baseUnit: 'g', controlMode: 'bulk', storageType: 'frozen', minStock: 1 });
  const packaged = await api('POST', '/admin/catalog/products', token, { name: unique('Admin stock package'), categoryId: category.body.id, baseUnit: 'un', controlMode: 'package', storageType: 'dry', minStock: 5 });
  const elsewhere = await api('POST', '/admin/catalog/products', token, { name: unique('Admin stock elsewhere'), categoryId: otherCategory.body.id, baseUnit: 'g', controlMode: 'bulk', storageType: 'frozen', minStock: 1 });
  const [dryLocation] = await sql<{ id: string }>(`insert into public.storage_locations(name,storage_type) values ($1,'dry') returning id`, [unique('Admin dry location')]);
  const [frozenLocation] = await sql<{ id: string }>(`insert into public.storage_locations(name,storage_type) values ($1,'frozen') returning id`, [unique('Admin frozen location')]);
  const [receiver] = await sql<{ id: string }>(`insert into public.employees(display_name) values ($1) returning id`, [unique('Package receiver')]);
  await sql(`insert into public.stock_lots(product_id,location_id,expiry_date,quantity) values ($1,$2,'2032-01-01',4),($3,$2,'2032-02-01',13),($4,$5,'2032-03-01',2)`, [below.body.id, dryLocation.id, sufficient.body.id, elsewhere.body.id, frozenLocation.id]);
  const [stockPackage] = await sql<{ id: string; code: string }>(`insert into public.stock_packages(product_id,location_id,quantity,expiry_date,received_by_employee) values ($1,$2,6,'2032-03-01',$3) returning id,code`, [packaged.body.id, dryLocation.id, receiver.id]);

  const all = await api('GET', '/admin/stock', token);
  expect(all.status).toBe(200);
  expect(all.headers.get('cache-control')).toBe('no-store');
  expect(all.body.items).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: below.body.id, totalQuantity: 4, minStock: 10, status: 'below_minimum', locations: [expect.objectContaining({ id: dryLocation.id, quantity: 4 })], lots: [expect.objectContaining({ locationId: dryLocation.id, quantity: 4 })], packages: [] }),
    expect.objectContaining({ id: sufficient.body.id, totalQuantity: 13, minStock: 10, status: 'sufficient' }),
    expect.objectContaining({ id: empty.body.id, totalQuantity: 0, minStock: 1, status: 'out_of_stock', locations: [], lots: [], packages: [] }),
    expect.objectContaining({ id: packaged.body.id, totalQuantity: 6, minStock: 5, status: 'sufficient', locations: [expect.objectContaining({ id: dryLocation.id, quantity: 6 })], lots: [], packages: [expect.objectContaining({ id: stockPackage.id, code: stockPackage.code, locationId: dryLocation.id, quantity: 6 })] }),
    expect.objectContaining({ id: elsewhere.body.id, totalQuantity: 2, status: 'sufficient', locations: [expect.objectContaining({ id: frozenLocation.id, quantity: 2 })] }),
  ]));

  const ids = (response: any) => response.body.items.map((item: { id: string }) => item.id);
  const categoryOnly = await api('GET', `/admin/stock?categoryId=${category.body.id}`, token);
  expect(ids(categoryOnly)).toEqual(expect.arrayContaining([below.body.id, sufficient.body.id, packaged.body.id]));
  expect(ids(categoryOnly)).not.toContain(empty.body.id);
  const locationOnly = await api('GET', `/admin/stock?locationId=${dryLocation.id}`, token);
  expect(ids(locationOnly)).toEqual(expect.arrayContaining([below.body.id, sufficient.body.id, packaged.body.id]));
  expect(locationOnly.body.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: elsewhere.body.id, totalQuantity: 0, locations: [], lots: [] })]));
  const storageOnly = await api('GET', '/admin/stock?storageType=dry', token);
  expect(ids(storageOnly)).toEqual(expect.arrayContaining([below.body.id, sufficient.body.id, packaged.body.id]));
  expect(storageOnly.body.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: elsewhere.body.id, totalQuantity: 0, locations: [], lots: [] })]));
  const belowOnly = await api('GET', '/admin/stock?belowMinimum=true', token);
  expect(ids(belowOnly)).toEqual(expect.arrayContaining([below.body.id, empty.body.id]));
  expect(ids(belowOnly)).not.toContain(sufficient.body.id);
  const notBelow = await api('GET', '/admin/stock?belowMinimum=false', token);
  expect(ids(notBelow)).toEqual(expect.arrayContaining([sufficient.body.id, packaged.body.id]));
  expect(ids(notBelow)).not.toContain(below.body.id);
});

test('[API-STOCK-ADMIN-READS-AC01] rejects invalid stock filters', async () => {
  const token = await admin();
  expect((await api('GET', '/admin/stock?belowMinimum=maybe', token)).status).toBe(400);
  expect((await api('GET', '/admin/stock?locationId=not-a-uuid', token)).status).toBe(400);
  expect((await api('GET', '/admin/stock?storageType=warm', token)).status).toBe(400);
});

test('[API-STOCK-ADMIN-READS-AC02] protects stock reads', async () => {
  expect((await api('GET', '/admin/stock')).status).toBe(401);
  const outsider = await createUser();
  expect((await api('GET', '/admin/stock', await login(outsider.email))).status).toBe(403);
});

test('[API-STOCK-ADMIN-READS-AC02] filters catalog products by whether their current stock is below the configured minimum', async () => {
  const token = await admin();
  const below = await api('POST', '/admin/catalog/products', token, {
    name: unique('Catalog below minimum'), baseUnit: 'g', controlMode: 'bulk', storageType: 'dry', minStock: 10,
  });
  const sufficient = await api('POST', '/admin/catalog/products', token, {
    name: unique('Catalog sufficient stock'), baseUnit: 'g', controlMode: 'bulk', storageType: 'dry', minStock: 10,
  });
  const withoutMinimum = await api('POST', '/admin/catalog/products', token, {
    name: unique('Catalog without minimum'), baseUnit: 'g', controlMode: 'bulk', storageType: 'dry', minStock: null,
  });
  expect([below.status, sufficient.status, withoutMinimum.status]).toEqual([201, 201, 201]);

  const [location] = await sql<{ id: string }>(`insert into public.storage_locations(name, storage_type)
    values ($1, 'dry') returning id`, [unique('Catalog filter location')]);
  await sql(`insert into public.stock_lots(product_id, location_id, expiry_date, quantity)
    values ($1, $3, '2032-01-01', 4), ($2, $3, '2032-01-01', 10)`, [
    below.body.id, sufficient.body.id, location.id,
  ]);

  const ids = (response: any) => response.body.items.map((item: { id: string }) => item.id);
  const belowMinimum = await api('GET', '/admin/catalog/products?belowMinimum=true', token);
  expect(belowMinimum.status).toBe(200);
  expect(ids(belowMinimum)).toContain(below.body.id);
  expect(ids(belowMinimum)).not.toContain(sufficient.body.id);
  expect(ids(belowMinimum)).not.toContain(withoutMinimum.body.id);

  const notBelowMinimum = await api('GET', '/admin/catalog/products?belowMinimum=false', token);
  expect(notBelowMinimum.status).toBe(200);
  expect(ids(notBelowMinimum)).toContain(sufficient.body.id);
  expect(ids(notBelowMinimum)).toContain(withoutMinimum.body.id);
  expect(ids(notBelowMinimum)).not.toContain(below.body.id);
});

test('[API-STOCK-ADMIN-READS-AC03] applies every movement filter across pages and exposes requested, applied and difference', async () => {
  const token = await admin();
  const [employee] = await sql<{ id: string }>(`insert into public.employees(display_name) values ($1) returning id`, [unique('Movement employee')]);
  const [otherEmployee] = await sql<{ id: string }>(`insert into public.employees(display_name) values ($1) returning id`, [unique('Other movement employee')]);
  const device = await createUser();
  const deviceToken = await login(device.email);
  const claims = JSON.parse(Buffer.from(deviceToken.split('.')[1], 'base64url').toString('utf8'));
  const [terminal] = await sql<{ id: string }>(`insert into public.terminals(name,auth_user_id,active,created_by,activated_at) values ($1,$2,true,$2,now()) returning id`, [unique('Movement terminal'), device.id]);
  await sql(`insert into jg_private.terminal_sessions(session_id,terminal_id,auth_user_id) values ($1,$2,$3)`, [claims.session_id, terminal.id, device.id]);
  const [destination] = await sql<{ id: string }>(`insert into public.withdrawal_destinations(name) values ($1) returning id`, [unique('Movement destination')]);
  const [otherDestination] = await sql<{ id: string }>(`insert into public.withdrawal_destinations(name) values ($1) returning id`, [unique('Other movement destination')]);
  const [product] = await sql<{ id: string }>(`insert into public.products(name,base_unit,control_mode,storage_type,min_stock) values ($1,'un','bulk','dry',1) returning id`, [unique('Movement product')]);
  const [otherProduct] = await sql<{ id: string }>(`insert into public.products(name,base_unit,control_mode,storage_type,min_stock) values ($1,'un','bulk','dry',1) returning id`, [unique('Other movement product')]);
  const [location] = await sql<{ id: string }>(`insert into public.storage_locations(name,storage_type) values ($1,'dry') returning id`, [unique('Movement location')]);
  const [otherLocation] = await sql<{ id: string }>(`insert into public.storage_locations(name,storage_type) values ($1,'dry') returning id`, [unique('Other movement location')]);
  const operation = async () => {
    const id = randomUUID();
    await sql(`insert into public.operation_requests(id,terminal_id,session_id,operation_type,idempotency_key,command,command_hash) values ($1,$2,$3,'jg_stock_withdrawal',$1,'{"kind":"stock_withdrawal","v":"1","items":[]}',jg_private.command_hash('jg_stock_withdrawal','{"kind":"stock_withdrawal","v":"1","items":[]}'))`, [id, terminal.id, claims.session_id]);
    return id;
  };
  const movement = async (kind: string, employeeId: string, destinationId: string, createdAt: string) => {
    const [row] = await sql<{ id: string }>(`insert into public.stock_movements(kind,operation_id,employee_id,terminal_id,destination_id,correlation_id,created_at) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [kind, await operation(), employeeId, terminal.id, destinationId, randomUUID(), createdAt]);
    return row;
  };
  const first = await movement('withdrawal', employee.id, destination.id, '2035-01-02T10:00:00Z');
  const second = await movement('withdrawal', employee.id, destination.id, '2035-01-03T10:00:00Z');
  const third = await movement('withdrawal', employee.id, destination.id, '2035-01-04T10:00:00Z');
  const different = await movement('receipt', otherEmployee.id, otherDestination.id, '2035-02-01T10:00:00Z');
  await sql(`insert into public.stock_movement_items(movement_id,product_id,from_location_id,requested_quantity,applied_quantity,shortfall_quantity) values ($1,$2,$3,8,5,3),($4,$2,$3,4,4,0),($5,$2,$3,2,2,0),($6,$7,$8,1,1,0)`, [first.id, product.id, location.id, second.id, third.id, different.id, otherProduct.id, otherLocation.id]);

  const pageOne = await api('GET', `/admin/stock/movements?employeeId=${employee.id}&destinationId=${destination.id}&page=1&pageSize=2`, token);
  const pageTwo = await api('GET', `/admin/stock/movements?employeeId=${employee.id}&destinationId=${destination.id}&page=2&pageSize=2`, token);
  expect(pageOne.body).toMatchObject({ page: 1, pageSize: 2, total: 3, items: [expect.objectContaining({ id: third.id }), expect.objectContaining({ id: second.id })] });
  expect(pageTwo.body).toMatchObject({ page: 2, pageSize: 2, total: 3, items: [expect.objectContaining({ id: first.id })] });
  const ids = (response: any) => response.body.items.map((item: { id: string }) => item.id);
  const period = await api('GET', '/admin/stock/movements?from=2035-01-03T00:00:00Z&to=2035-01-04T00:00:00Z', token);
  expect(ids(period)).toContain(second.id);
  expect(ids(period)).not.toContain(first.id);
  expect(ids(period)).not.toContain(third.id);
  const type = await api('GET', '/admin/stock/movements?type=withdrawal', token);
  expect(ids(type)).toContain(first.id);
  expect(ids(type)).not.toContain(different.id);
  const byProduct = await api('GET', `/admin/stock/movements?productId=${product.id}`, token);
  expect(ids(byProduct)).toContain(first.id);
  expect(ids(byProduct)).not.toContain(different.id);
  const byLocation = await api('GET', `/admin/stock/movements?locationId=${location.id}`, token);
  expect(ids(byLocation)).toContain(first.id);
  expect(ids(byLocation)).not.toContain(different.id);
  const byEmployee = await api('GET', `/admin/stock/movements?employeeId=${employee.id}`, token);
  expect(ids(byEmployee)).toContain(first.id);
  expect(ids(byEmployee)).not.toContain(different.id);
  const byDestination = await api('GET', `/admin/stock/movements?destinationId=${destination.id}`, token);
  expect(ids(byDestination)).toContain(first.id);
  expect(ids(byDestination)).not.toContain(different.id);
  const divergent = await api('GET', '/admin/stock/movements?divergence=true', token);
  expect(ids(divergent)).toContain(first.id);
  expect(ids(divergent)).not.toContain(second.id);

  const detail = await api('GET', `/admin/stock/movements/${first.id}`, token);
  expect(detail.status).toBe(200);
  expect(detail.body.items).toEqual([expect.objectContaining({ requestedQuantity: 8, appliedQuantity: 5, difference: 3, productId: product.id })]);
});

test('[API-STOCK-ADMIN-READS-AC03] rejects invalid movement filters and missing movement details', async () => {
  const token = await admin();
  expect((await api('GET', '/admin/stock/movements?type=unknown', token)).status).toBe(400);
  expect((await api('GET', '/admin/stock/movements?from=2035-01-02&to=2035-01-01', token)).status).toBe(400);
  expect((await api('GET', '/admin/stock/movements?pageSize=101', token)).status).toBe(400);
  expect((await api('GET', '/admin/stock/movements/not-a-uuid', token)).status).toBe(400);
  expect((await api('GET', `/admin/stock/movements/${randomUUID()}`, token)).status).toBe(404);
});
