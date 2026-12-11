import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const activation = '4d1102be'.repeat(8);
const code = '2000001100011';
const product = { id: 'p1', name: 'Creme de leite', baseUnit: 'g', controlMode: 'bulk', storageType: 'dry' };
const presentations = [
  { id: 'pres-unit', kind: 'unit', description: 'Caixinha 200 g', brand: 'Dona Clara', defaultContent: 200, baseQuantity: 200, active: true, linkedCodeCount: 2 },
  { id: 'pres-pack', kind: 'pack', description: 'Caixa com 27', brand: 'Dona Clara', defaultContent: null, baseQuantity: 5400, active: true, linkedCodeCount: 0 },
  { id: 'pres-old', kind: 'unit', description: 'Inativa', brand: null, defaultContent: 1, baseQuantity: 1, active: false, linkedCodeCount: 9 },
];
const employees = [
  { id: 'operator', displayName: 'Marta Lima', active: true, roles: ['operator'], hasPin: true },
  { id: 'manager', displayName: 'Patrícia Gomes', active: true, roles: ['stock_manager'], hasPin: true },
  { id: 'admin', displayName: 'Ana Ribeiro', active: true, roles: ['administrator'], hasPin: true },
  { id: 'inactive', displayName: 'Thiago Nunes', active: false, roles: ['administrator'], hasPin: true },
];

async function fixtureT05(page) {
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(activation);
  await page.getByTestId('t01.activate').click();
  await page.getByTestId('t01.continue').click();
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill(code);
  await page.getByTestId('t04.submit').click();
  await page.getByTestId('t04.link').click();
}

async function appT05(page, confirm = null, lookup = null) {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, { name: 'Câmara fria' });
  await mockApi(page, '/terminal/catalog/search', 200, { items: [product, { ...product, id: 'inactive', name: 'Farinha inativa', active: false }] });
  await mockApi(page, /\/terminal\/catalog\/products\/p1\/presentations/, 200, { items: presentations });
  await mockApi(page, '/terminal/operations/prepare', 200, { operationId: 'op-link-1' });
  await mockApi(page, '/terminal/employees', 200, { items: employees });
  if (confirm) await mockApi(page, '/terminal/operations/confirm', confirm.status, confirm.body);
  // T05 starts from T04's "not found" state. Keep that lookup explicit so
  // isolateBackend does not turn the setup into an unrelated 503; AC09 can
  // still replace it with the race/conflict response it needs.
  if (lookup) {
    let lookupCalls = 0;
    await page.route(/^http:\/\/api\.test\/terminal\/catalog\/lookup(?:\?|$)/, async route => {
      lookupCalls += 1;
      const response = lookupCalls === 1
        ? { status: 200, body: { status: 'not_found' } }
        : lookup;
      await route.fulfill({ status: response.status, json: response.body, headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      } });
    });
  } else {
    await mockApi(page, '/terminal/catalog/lookup', 200, { status: 'not_found' });
  }
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal');
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill(code);
  await page.getByTestId('t04.submit').click();
  await page.getByTestId('t04.link').click();
}

test('[T05-AC01] abre com o código e a simbologia lidos na T04', async ({ page }) => {
  await fixtureT05(page);
  await expect(page.getByTestId('t05.code')).toContainText(`${code} · EAN-13`);
  await expect(page.getByTestId('t05.screen')).toHaveAttribute('data-state', 'search');
});

test('[T05-AC02] busca todas as palavras sem acentos e exclui produto inativo', async ({ page }) => {
  await fixtureT05(page);
  await page.getByTestId('t05.search').fill('LEITE creme');
  await expect(page.getByTestId('t05.product')).toHaveCount(1);
  await expect(page.getByTestId('t05.product')).toContainText('Creme de leite');
  await page.getByTestId('t05.search').fill('xyz inexistente');
  await expect(page.getByTestId('t05.no-results')).toBeVisible();
});

test('[T05-AC03] lista apresentações ativas com coletivas abaixo e contagem', async ({ page }) => {
  await appT05(page);
  await page.getByTestId('t05.search').fill('creme');
  await page.getByTestId('t05.product').click();
  await expect(page.getByTestId('t05.presentation')).toHaveCount(2);
  await expect(page.getByTestId('t05.presentation').nth(0)).toHaveAttribute('data-kind', 'unit');
  await expect(page.getByTestId('t05.presentation').nth(1)).toHaveAttribute('data-kind', 'pack');
  await expect(page.getByTestId('t05.presentations')).toContainText('2 códigos já vinculados');
});

test('[T05-AC04] revisão mostra os três dados e avisa códigos existentes', async ({ page }) => {
  await fixtureT05(page);
  await page.getByTestId('t05.search').fill('creme');
  await page.getByTestId('t05.product').click();
  await page.getByTestId('t05.presentation').first().click();
  await expect(page.getByTestId('t05.summary')).toContainText(code);
  await expect(page.getByTestId('t05.summary')).toContainText('Creme de leite');
  await expect(page.getByTestId('t05.has-codes')).toBeVisible();
});

test('[T05-AC05] identificação inclui gestor e administrador, e selecionar não confirma', async ({ page }) => {
  await appT05(page);
  await page.getByTestId('t05.search').fill('creme'); await page.getByTestId('t05.product').click(); await page.getByTestId('t05.presentation').first().click();
  await page.getByTestId('t05.continue').click();
  await expect(page.getByTestId('t02.screen')).toContainText('Quem vai autorizar?');
  await expect(page.getByTestId('t02.employee').filter({ hasText: 'Patrícia Gomes' })).toBeVisible();
  await expect(page.getByTestId('t02.employee').filter({ hasText: 'Ana Ribeiro' })).toBeVisible();
  await page.getByTestId('t02.employee').filter({ hasText: 'Patrícia Gomes' }).click();
  await expect(page.getByTestId('t03.operation')).toHaveCount(0);
});

test('[T05-AC06] PIN tem quatro dígitos, uma confirmação e não persiste o segredo', async ({ page }) => {
  await appT05(page, { status: 200, body: { ok: true } });
  await page.getByTestId('t05.search').fill('creme'); await page.getByTestId('t05.product').click(); await page.getByTestId('t05.presentation').first().click(); await page.getByTestId('t05.continue').click();
  await page.getByTestId('t02.employee').filter({ hasText: 'Patrícia Gomes' }).click(); await page.getByTestId('t02.continue').click();
  await page.keyboard.type('1234');
  expect(await page.locator('body').innerHTML()).not.toContain('1234');
  let calls = 0; page.on('request', request => { if (request.url().endsWith('/terminal/operations/confirm')) calls++; });
  await page.getByTestId('t05.confirm').click(); await expect(page.getByTestId('t05.success')).toBeVisible(); expect(calls).toBe(1);
});

test('[T05-AC07] operador recebe a mesma recusa genérica do PIN', async ({ page }) => {
  await appT05(page);
  await page.getByTestId('t05.search').fill('creme'); await page.getByTestId('t05.product').click(); await page.getByTestId('t05.presentation').first().click(); await page.getByTestId('t05.continue').click();
  await page.getByTestId('t02.employee').filter({ hasText: 'Marta Lima' }).click(); await page.getByTestId('t02.continue').click(); await page.keyboard.type('0000'); await page.getByTestId('t05.confirm').click();
  await expect(page.getByTestId('t03.message')).toHaveAttribute('data-kind', 'denied');
});

test('[T05-AC08] sucesso identifica apresentação e autorizador, e consulta volta ao encontrado', async ({ page }) => {
  await fixtureT05(page); await page.getByTestId('t05.search').fill('creme'); await page.getByTestId('t05.product').click(); await page.getByTestId('t05.presentation').first().click(); await page.getByTestId('t05.continue').click(); await page.getByTestId('t02.employee').filter({ hasText: 'Patrícia Gomes' }).click(); await page.getByTestId('t02.continue').click(); await page.keyboard.type('1234'); await page.getByTestId('t05.confirm').click();
  await expect(page.getByTestId('t05.success')).toContainText('Patrícia Gomes'); await page.getByTestId('t05.check').click(); await expect(page.getByTestId('t04.found')).toBeVisible();
});

test('[T05-AC09] denied consulta o código e mostra conflito quando já vinculado', async ({ page }) => {
  await appT05(page, { status: 200, body: { ok: false, reason: 'denied' } }, { status: 200, body: { status: 'found', product, presentation: presentations[0] } });
  await page.getByTestId('t05.search').fill('creme'); await page.getByTestId('t05.product').click(); await page.getByTestId('t05.presentation').first().click(); await page.getByTestId('t05.continue').click(); await page.getByTestId('t02.employee').filter({ hasText: 'Patrícia Gomes' }).click(); await page.getByTestId('t02.continue').click(); await page.keyboard.type('0000'); await page.getByTestId('t05.confirm').click();
  await expect(page.getByTestId('t05.conflict')).toBeVisible(); await expect(page.getByTestId('t05.conflict')).toContainText('Nada foi alterado');
});

test('[T05-AC10] voltar recua etapas e da etapa 1 retorna ao não cadastrado', async ({ page }) => {
  await fixtureT05(page); await page.getByTestId('t05.search').fill('creme'); await page.getByTestId('t05.product').click(); await page.getByTestId('t05.back').click(); await expect(page.getByTestId('t05.screen')).toHaveAttribute('data-state', 'search'); await page.getByTestId('t05.back').click(); await expect(page.getByTestId('t04.not-found')).toBeVisible();
});
