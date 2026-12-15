import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const activationCode = '4d1102be'.repeat(8);
const bulkCode = '2000001000014';
const appLookup = { status: 200, body: { status: 'found', product: { id: 'p1', name: 'Arroz', baseUnit: 'g', controlMode: 'bulk' }, presentation: { id: 'pr1', description: 'Saco 500 g', defaultContent: 500, baseQuantity: 500 } } };
const appStock = { totalQuantity: 500, locations: [{ id: 'dry', name: 'Estoque seco', quantity: 500 }] };

async function fixtureT07(page) {
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(activationCode);
  await page.getByTestId('t01.activate').click();
  await page.getByTestId('t01.continue').click();
  await page.getByTestId('t04.opt-withdraw').click();
  await expect(page.getByTestId('t07.destination')).toBeVisible();
}

async function appT07(page, destination = { id: 1, name: 'Cozinha', active: true }, lookup = null, stock = null, confirm = { status: 200, body: { ok: true } }) {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, { name: 'Câmara fria' });
  await mockApi(page, '/terminal/stock/destinations', 200, { items: destination ? [destination, { id: 2, name: 'Inativo', active: false }] : [] });
  if (lookup) await mockApi(page, '/terminal/catalog/lookup', lookup.status, lookup.body);
  if (stock) await mockApi(page, /\/terminal\/stock\/products\//, 200, stock);
  await mockApi(page, '/terminal/employees', 200, { items: [{ id: 'marta', displayName: 'Marta Lima', active: true, roles: ['operator'], hasPin: true }] });
  await mockApi(page, '/terminal/operations/prepare', 200, { operationId: 'withdrawal-1' });
  await mockApi(page, '/terminal/operations/confirm', confirm.status, confirm.body);
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal');
  await page.getByTestId('t04.opt-withdraw').click();
  await expect(page.getByTestId('t07.destination')).toBeVisible();
}

async function addAppWithdrawalAndOpenPin(page, itemCount = 1) {
  await page.getByTestId('t07.destination-option').first().click();
  for (let index = 0; index < itemCount; index += 1) {
    await page.getByTestId('code-reader.input').fill(bulkCode);
    await page.getByTestId('code-reader.input').press('Enter');
    await page.getByTestId('op.item-add').click();
  }
  await page.getByTestId('op.go-review').click();
  await page.getByTestId('op.confirm').click();
  await page.getByTestId('t02.employee').filter({ hasText: 'Marta Lima' }).click();
  await page.getByTestId('t02.continue').click();
  await expect(page.getByTestId('t03.screen')).toBeVisible();
}

test('[T07-AC01] começa pelo destino e só mostra destinos ativos', async ({ page }) => {
  await fixtureT07(page);
  await expect(page.getByTestId('t07.destination-option')).toHaveCount(4);
  await expect(page.getByText('Inativo', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('code-reader.input')).toHaveCount(0);
  await page.getByTestId('t07.destination-option').filter({ hasText: 'Cozinha' }).click();
  await expect(page.getByTestId('code-reader.input')).toBeVisible();
});

test('[T07-AC02] destino aparece na lista, revisão e cartão T03 e pode ser trocado', async ({ page }) => {
  await fixtureT07(page);
  await page.getByTestId('t07.destination-option').filter({ hasText: 'Cozinha' }).click();
  await expect(page.getByTestId('op.context')).toContainText('Destino: Cozinha');
  await page.getByTestId('code-reader.input').fill(bulkCode);
  await page.getByTestId('code-reader.input').press('Enter');
  await page.getByTestId('op.item-add').click();
  await page.getByTestId('op.go-review').click();
  await expect(page.getByTestId('t07.review').getByTestId('op.context')).toContainText('Destino: Cozinha');
  await page.getByTestId('op.change-context').click();
  await page.getByTestId('t07.destination-option').filter({ hasText: 'Delivery' }).click();
  await expect(page.getByTestId('op.context')).toContainText('Destino: Delivery');
  await expect(page.getByTestId('op.context')).not.toContainText('Cozinha');
  await page.getByTestId('op.go-review').click();
  await expect(page.getByTestId('t07.review').getByTestId('op.context')).toContainText('Destino: Delivery');
  await page.getByTestId('op.confirm').click();
  await page.getByTestId('t02.employee').filter({ hasText: 'Carlos Menezes' }).click();
  await page.getByTestId('t02.continue').click();
  await expect(page.getByTestId('t03.operation')).toContainText('destino Delivery');
  await expect(page.getByTestId('t03.operation')).not.toContainText('destino Cozinha');
});

test('[T07-AC03] BULK abre quantidade, equivalência e local com saldo', async ({ page }) => {
  await fixtureT07(page);
  await page.getByTestId('t07.destination-option').first().click();
  await page.getByTestId('code-reader.input').fill(bulkCode);
  await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('t07.item')).toBeVisible();
  await expect(page.getByTestId('op.qty')).toHaveValue('1');
  await expect(page.getByTestId('op.equivalence')).toContainText('200 g');
  await expect(page.getByTestId('op.location')).toContainText('disponível');
});

test('[T07-AC04] saldo insuficiente avisa e mantém adicionar habilitado', async ({ page }) => {
  await fixtureT07(page);
  await page.getByTestId('t07.destination-option').first().click();
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  await page.getByTestId('op.qty').fill('2');
  await expect(page.getByTestId('op.shortfall')).toContainText('diferença');
  await expect(page.getByTestId('op.item-add')).toBeEnabled();
});

test('[T07-AC05] desconta do saldo os itens iguais já adicionados', async ({ page }) => {
  await fixtureT07(page);
  await page.getByTestId('t07.destination-option').first().click();
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter'); await page.getByTestId('op.item-add').click();
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('op.location')).toContainText('3.600 g disponível');
});

test('[T07-AC06] QR PACKAGE adiciona embalagem inteira sem quantidade', async ({ page }) => {
  await fixtureT07(page);
  await page.getByTestId('t07.destination-option').first().click();
  await page.getByTestId('code-reader.input').fill('JG-000117'); await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('op.package')).toContainText('Embalagem inteira');
  await expect(page.getByTestId('op.qty')).toHaveCount(0);
});

test('[T07-AC07] recusa embalagem fora de estoque com situação e última movimentação', async ({ page }) => {
  await appT07(page, { id: 1, name: 'Cozinha', active: true }, null, null);
  await mockApi(page, /\/terminal\/stock\/packages\/JG-000117/, 200, { code: 'JG-000117', status: 'withdrawn', quantity: 800, lastMovementAt: '2026-12-08T14:10:00Z', product: { id: 'p1', name: 'Filé de frango', baseUnit: 'g' }, location: { id: 'cold', name: 'Câmara fria' } });
  await page.getByTestId('t07.destination-option').first().click();
  await page.getByTestId('code-reader.input').fill('JG-000117'); await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('op.message')).toHaveAttribute('data-kind', 'pkg-out');
  await expect(page.getByTestId('op.message')).toContainText('Retirada');
  await expect(page.getByTestId('op.message')).toContainText('08/12/2026');
});

test('[T07-AC08] não permite a mesma embalagem duas vezes', async ({ page }) => {
  await fixtureT07(page); await page.getByTestId('t07.destination-option').first().click();
  await page.getByTestId('code-reader.input').fill('JG-000117'); await page.getByTestId('code-reader.input').press('Enter'); await page.getByTestId('op.item-add').click();
  await page.getByTestId('code-reader.input').fill('JG-000117'); await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('op.message')).toHaveAttribute('data-kind', 'pkg-dup');
  await expect(page.getByTestId('oplist.item')).toHaveCount(1);
});

test('[T07-AC09] revisão contabiliza faltas e um PIN confirma todos os itens', async ({ page }) => {
  await appT07(page, undefined, appLookup, appStock);
  const prepares = [];
  const confirmations = [];
  page.on('request', request => {
    if (request.url().endsWith('/terminal/operations/prepare')) prepares.push(request);
    if (request.url().endsWith('/terminal/operations/confirm')) confirmations.push(request);
  });
  await page.getByTestId('t07.destination-option').first().click();
  for (let index = 0; index < 2; index += 1) {
    await page.getByTestId('code-reader.input').fill(bulkCode);
    await page.getByTestId('code-reader.input').press('Enter');
    await page.getByTestId('op.item-add').click();
  }
  await page.getByTestId('op.go-review').click();
  await expect(page.getByTestId('op.review-shortfall')).toContainText('1 item');
  await expect(page.getByTestId('oplist.warning')).toHaveCount(1);
  await page.getByTestId('op.confirm').click();
  await page.getByTestId('t02.employee').filter({ hasText: 'Marta Lima' }).click();
  await page.getByTestId('t02.continue').click();
  await expect(page.getByTestId('t03.operation')).toContainText('2 itens');
  await expect(page.getByTestId('t03.operation')).toContainText('Um único PIN confirma tudo');
  await page.keyboard.type('1234');
  await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t07.success')).toBeVisible();
  expect(prepares).toHaveLength(1);
  expect(prepares[0].postDataJSON().command.items).toHaveLength(2);
  expect(confirmations).toHaveLength(1);
  expect(confirmations[0].postDataJSON()).toMatchObject({ operationId: 'withdrawal-1', employeeId: 'marta' });
});

test('[T07-AC10] sucesso informa divergência', async ({ page }) => {
  await fixtureT07(page); await page.getByTestId('t07.destination-option').first().click(); await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter'); await page.getByTestId('op.qty').fill('2'); await page.getByTestId('op.item-add').click(); await page.getByTestId('op.go-review').click(); await page.getByTestId('op.confirm').click(); await page.getByTestId('t02.employee').filter({ hasText: 'Carlos Menezes' }).click(); await page.getByTestId('t02.continue').click(); await page.keyboard.type('1234'); await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t07.success')).toBeVisible(); await expect(page.getByTestId('op.success-shortfall')).toContainText('divergência');
});

test('[T07-AC11] PIN recusado permanece na T03 e não registra retirada', async ({ page }) => {
  await appT07(page, undefined, appLookup, appStock, { status: 200, body: { ok: false, reason: 'denied' } });
  const confirmations = [];
  page.on('request', request => { if (request.url().endsWith('/terminal/operations/confirm')) confirmations.push(request); });
  await addAppWithdrawalAndOpenPin(page);
  await page.keyboard.type('0000');
  await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t03.message')).toHaveAttribute('data-kind', 'denied');
  await expect(page.getByTestId('t03.message')).toContainText('Nada foi autorizado');
  await expect(page.getByTestId('t03.screen')).toBeVisible();
  await expect(page.getByTestId('t07.success')).toHaveCount(0);
  expect(confirmations).toHaveLength(1);
});

test('[T07-AC11] resposta 503 permanece na T03 e não registra retirada', async ({ page }) => {
  await appT07(page, undefined, appLookup, appStock, { status: 503, body: { reason: 'unavailable' } });
  const confirmations = [];
  page.on('request', request => { if (request.url().endsWith('/terminal/operations/confirm')) confirmations.push(request); });
  await addAppWithdrawalAndOpenPin(page);
  await page.keyboard.type('1234');
  await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t03.message')).toHaveAttribute('data-kind', 'unavailable');
  await expect(page.getByTestId('t03.message')).toContainText('Nada foi autorizado');
  await expect(page.getByTestId('t03.screen')).toBeVisible();
  await expect(page.getByTestId('t07.success')).toHaveCount(0);
  expect(confirmations).toHaveLength(1);
});

test('[T07-AC11] falha de conexão permanece na T03 e não registra retirada', async ({ page }) => {
  await appT07(page, undefined, appLookup, appStock);
  await page.route('http://api.test/terminal/operations/confirm', route => route.abort());
  const confirmations = [];
  page.on('request', request => { if (request.url().endsWith('/terminal/operations/confirm')) confirmations.push(request); });
  await addAppWithdrawalAndOpenPin(page);
  await page.keyboard.type('1234');
  await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t03.message')).toHaveAttribute('data-kind', 'network');
  await expect(page.getByTestId('t03.message')).toContainText('Nada foi autorizado');
  await expect(page.getByTestId('t03.screen')).toBeVisible();
  await expect(page.getByTestId('t07.success')).toHaveCount(0);
  expect(confirmations).toHaveLength(1);
});
