import { randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

async function admin() {
  const user = await createUser();
  await sql(`with e as (insert into public.employees(display_name) values ($2) returning id), r as (insert into public.employee_roles(employee_id,role) select id,'administrator' from e), u as (insert into public.user_roles(user_id,role) values ($1,'administrator')) insert into public.admin_employee_links(user_id,employee_id) select $1,id from e`, [user.id, `Stock admin ${user.id}`]);
  return login(user.email);
}

const unique = (prefix: string) => `${prefix} ${randomUUID()}`;

test('[API-STOCK-ADMIN-READS-AC01] returns balance, minimum status, local detail, lots and packages with filters', async () => {
  const token = await admin();
  const category = await api('POST', '/admin/catalog/categories', token, { name: unique('Stock category') });
  const product = await api('POST', '/admin/catalog/products', token, { name: unique('Admin stock bulk'), categoryId: category.body.id, baseUnit: 'g', controlMode: 'bulk', storageType: 'dry', minStock: 10 });
  const [location] = await sql<{ id: string }>(`insert into public.storage_locations(name,storage_type) values ($1,'dry') returning id`, [unique('Admin stock location')]);
  await sql(`insert into public.stock_lots(product_id,location_id,expiry_date,quantity) values ($1,$2,'2032-01-01',4)`, [product.body.id, location.id]);
  const result = await api('GET', `/admin/stock?categoryId=${category.body.id}&locationId=${location.id}&storageType=dry&belowMinimum=true`, token);
  expect(result.status).toBe(200);
  expect(result.headers.get('cache-control')).toBe('no-store');
  expect(result.body.items).toEqual([expect.objectContaining({ id: product.body.id, totalQuantity: 4, minStock: 10, status: 'below_minimum', locations: [expect.objectContaining({ id: location.id, quantity: 4 })], lots: [expect.objectContaining({ locationId: location.id, quantity: 4 })], packages: [] })]);
  expect((await api('GET', `/admin/catalog/products?belowMinimum=true`, token)).body.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: product.body.id })]));
});

test('[API-STOCK-ADMIN-READS-AC02] protects stock reads and validates filters', async () => {
  expect((await api('GET', '/admin/stock')).status).toBe(401);
  const outsider = await createUser();
  expect((await api('GET', '/admin/stock', await login(outsider.email))).status).toBe(403);
  const token = await admin();
  expect((await api('GET', '/admin/stock?belowMinimum=maybe', token)).status).toBe(400);
  expect((await api('GET', '/admin/stock?locationId=not-a-uuid', token)).status).toBe(400);
  expect((await api('GET', '/admin/stock/movements?pageSize=101', token)).status).toBe(400);
  expect((await api('GET', '/admin/stock/movements/not-a-uuid', token)).status).toBe(400);
});

test('[API-STOCK-ADMIN-READS-AC03] lists movements with pagination and exposes requested, applied and difference in detail', async () => {
  const token = await admin();
  const [employee] = await sql<{ id: string }>(`insert into public.employees(display_name) values ($1) returning id`, [unique('Movement employee')]);
  const device = await createUser();
  const deviceToken = await login(device.email);
  const claims = JSON.parse(Buffer.from(deviceToken.split('.')[1], 'base64url').toString('utf8'));
  const [terminal] = await sql<{ id: string }>(`insert into public.terminals(name,auth_user_id,active,created_by,activated_at) values ($1,$2,true,$2,now()) returning id`, [unique('Movement terminal'), device.id]);
  await sql(`insert into jg_private.terminal_sessions(session_id,terminal_id,auth_user_id) values ($1,$2,$3)`, [claims.session_id, terminal.id, device.id]);
  const operationId = randomUUID();
  await sql(`insert into public.operation_requests(id,terminal_id,session_id,operation_type,idempotency_key,command,command_hash) values ($1,$2,$3,'jg_stock_withdrawal',$1,'{"kind":"stock_withdrawal","v":"1","items":[]}',jg_private.command_hash('jg_stock_withdrawal','{"kind":"stock_withdrawal","v":"1","items":[]}'))`, [operationId, terminal.id, claims.session_id]);
  const [product] = await sql<{ id: string }>(`insert into public.products(name,base_unit,control_mode,storage_type,min_stock) values ($1,'un','bulk','dry',1) returning id`, [unique('Movement product')]);
  const [movement] = await sql<{ id: string }>(`insert into public.stock_movements(kind,operation_id,employee_id,terminal_id,correlation_id) values ('withdrawal',$1,$2,$3,$4) returning id`, [operationId, employee.id, terminal.id, randomUUID()]);
  await sql(`insert into public.stock_movement_items(movement_id,product_id,requested_quantity,applied_quantity,shortfall_quantity) values ($1,$2,8,5,3)`, [movement.id, product.id]);
  const listed = await api('GET', `/admin/stock/movements?productId=${product.id}&divergence=true&page=1&pageSize=10`, token);
  expect(listed.status).toBe(200);
  expect(listed.body).toMatchObject({ page: 1, pageSize: 10, total: 1, items: [expect.objectContaining({ id: movement.id, type: 'withdrawal', hasDivergence: true })] });
  const detail = await api('GET', `/admin/stock/movements/${movement.id}`, token);
  expect(detail.status).toBe(200);
  expect(detail.body.items).toEqual([expect.objectContaining({ requestedQuantity: 8, appliedQuantity: 5, difference: 3, productId: product.id })]);
});
