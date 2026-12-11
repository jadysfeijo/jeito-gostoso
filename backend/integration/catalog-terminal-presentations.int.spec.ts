import { randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

async function terminal() {
  const owner = await createUser();
  const device = await createUser();
  await sql('update auth.users set is_anonymous = true where id = $1', [device.id]);
  const token = await login(device.email);
  const sessionId = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).session_id;
  const terminalId = randomUUID();
  await sql(`insert into public.terminals(id,name,auth_user_id,active,created_by,activated_at)
    values ($1,$2,$3,true,$4,now())`, [terminalId, `Presentation terminal ${terminalId}`, device.id, owner.id]);
  await sql('insert into jg_private.terminal_sessions(session_id,terminal_id,auth_user_id) values ($1,$2,$3)', [sessionId, terminalId, device.id]);
  return { token };
}

test('[API-CAT-TERM-PRESENTATIONS-AC01] lists active presentations with brand, conversion data and active barcode counts', async () => {
  const { token } = await terminal();
  const suffix = randomUUID();
  const [{ id: brand }] = await sql<{ id: string }>('insert into public.brands(name) values ($1) returning id', [`Marca ${suffix}`]);
  const [{ id: product }] = await sql<{ id: string }>(`insert into public.products(name,base_unit,control_mode,storage_type)
    values ($1,'g','bulk','dry') returning id`, [`Produto ${suffix}`]);
  const [{ id: unit }] = await sql<{ id: string }>(`insert into public.product_presentations(product_id,brand_id,description,kind,default_content)
    values ($1,$2,'Unitária 200 g','unit',200) returning id`, [product, brand]);
  const [{ id: pack }] = await sql<{ id: string }>(`insert into public.product_presentations(product_id,description,kind,contained_presentation_id,contained_quantity)
    values ($1,'Caixa com 6','pack',$2,6) returning id`, [product, unit]);
  const [{ id: inactive }] = await sql<{ id: string }>(`insert into public.product_presentations(product_id,description,kind,default_content)
    values ($1,'Inativa','unit',10) returning id`, [product]);
  await sql(`insert into public.presentation_barcodes(presentation_id,code,symbology) values ($1,$2,'other'),($1,$3,'other'),($4,$5,'other')`,
    [unit, `U-${suffix}`, `U2-${suffix}`, pack, `P-${suffix}`]);
  await sql('update public.presentation_barcodes set active=false where code=$1', [`U2-${suffix}`]);
  await sql('update public.product_presentations set active=false where id=$1', [inactive]);

  const response = await api('GET', `/terminal/catalog/products/${product}/presentations`, token);
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ items: [
    { id: unit, kind: 'unit', description: 'Unitária 200 g', brand: `Marca ${suffix}`, defaultContent: 200, containedQuantity: null, baseQuantity: 200, barcodeCount: 1 },
    { id: pack, kind: 'pack', description: 'Caixa com 6', brand: null, defaultContent: null, containedQuantity: 6, baseQuantity: 1200, barcodeCount: 1 },
  ] });
  expect(response.text).not.toMatch(/created|updated|version|terminal|user|audit/i);
});

test('[API-CAT-TERM-PRESENTATIONS-AC02] requires a terminal session and validates product scope', async () => {
  const { token } = await terminal();
  const product = randomUUID();
  expect((await api('GET', `/terminal/catalog/products/${product}/presentations`)).status).toBe(401);
  expect((await api('GET', '/terminal/catalog/products/not-a-uuid/presentations', token)).status).toBe(400);
  expect((await api('GET', `/terminal/catalog/products/${product}/presentations`, token)).body).toEqual({ items: [] });
});

test('[API-CAT-TERM-PRESENTATIONS-AC03] enriches collective lookup with its contained unit', async () => {
  const { token } = await terminal();
  const product = randomUUID();
  const unit = randomUUID();
  const pack = randomUUID();
  const code = `L-${randomUUID()}`;
  await sql(`insert into public.products(id,name,base_unit,control_mode,storage_type) values ($1,$2,'g','bulk','dry')`, [product, `Lookup ${product}`]);
  await sql(`insert into public.product_presentations(id,product_id,description,kind,default_content) values ($1,$2,'Unitária','unit',250)`, [unit, product]);
  await sql(`insert into public.product_presentations(id,product_id,description,kind,contained_presentation_id,contained_quantity) values ($1,$2,'Caixa','pack',$3,4)`, [pack, product, unit]);
  await sql(`insert into public.presentation_barcodes(presentation_id,code,symbology) values ($1,$2,'other')`, [pack, code]);
  const response = await api('GET', `/terminal/catalog/lookup?code=${code}`, token);
  expect(response.body.presentation).toEqual(expect.objectContaining({
    baseQuantity: 1000,
    containedPresentation: { name: 'Unitária', content: 250 },
  }));
  expect(response.text).not.toMatch(/created|updated|version|terminal|user|audit/i);
});
