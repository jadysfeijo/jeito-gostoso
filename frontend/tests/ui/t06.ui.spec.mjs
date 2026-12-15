import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const activationCode = '4d1102be'.repeat(8);
const bulkCode = '2000001000014';

async function fixtureT06(page) {
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(activationCode);
  await page.getByTestId('t01.activate').click();
  await page.getByTestId('t01.continue').click();
  await page.getByTestId('t04.opt-receipt').click();
  await expect(page.getByTestId('t06.screen')).toBeVisible();
}

async function appT06(page, lookup, confirm = { ok: true, packageCodes: [] }, me = { name: 'Câmara fria', locations: [{ id: 'cold', name: 'Câmara fria', storageType: 'refrigerated', isDefault: true }] }) {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, me);
  await mockApi(page, '/terminal/catalog/lookup', lookup.status, lookup.body);
  await mockApi(page, '/terminal/operations/prepare', 200, { operationId: 'receipt-operation' });
  await mockApi(page, '/terminal/operations/confirm', confirm.status ?? 200, confirm.body ?? confirm);
  await mockApi(page, '/terminal/employees?purpose=stock', 200, { items: [{ id: '6', displayName: 'Marta Lima', active: true, roles: ['operator'], hasPin: true }] });
  await mockApi(page, '/terminal/employees', 200, { items: [{ id: '6', displayName: 'Marta Lima', active: true, roles: ['operator'], hasPin: true }] });
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal');
  await page.getByTestId('t04.opt-receipt').click();
  await expect(page.getByTestId('t06.screen')).toBeVisible();
}

test('[T06-AC01] Dar entrada abre lista vazia e foca o leitor', async ({ page }) => {
  await fixtureT06(page);
  await expect(page.getByTestId('op.empty')).toBeVisible();
  await expect(page.getByTestId('code-reader.input')).toBeFocused();
});

test('[T06-AC02] código BULK com conteúdo abre quantidade 1 e equivalência', async ({ page }) => {
  await fixtureT06(page);
  await page.getByTestId('code-reader.input').fill(bulkCode);
  await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('t06.item')).toBeVisible();
  await expect(page.getByTestId('op.qty')).toHaveValue('1');
  await expect(page.getByTestId('op.equivalence')).toContainText('1 caixas × 27 = 27 un = 5.400 g');
});

test('[T06-AC03] quantidade atualiza equivalência calculada', async ({ page }) => {
  await fixtureT06(page);
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  await page.getByTestId('op.qty').fill('3');
  await expect(page.getByTestId('op.equivalence')).toHaveText('3 caixas × 27 = 81 un = 16.200 g');
});

test('[T06-AC04] quantidade vazia, zero e fracionada bloqueiam adicionar com error-qty', async ({ page }) => {
  await fixtureT06(page);
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  for (const value of ['', '0', '1.5']) {
    await page.getByTestId('op.qty').fill(value);
    await expect(page.getByTestId('op.error-qty')).toBeVisible();
    await expect(page.getByTestId('op.item-add')).toBeDisabled();
  }
});

test('[T06-AC05] BULK sem conteúdo abre no-content e não permite adicionar', async ({ page }) => {
  await appT06(page, { status: 200, body: { status: 'found', product: { id: 'p1', name: 'Arroz', baseUnit: 'g', controlMode: 'bulk', storageType: 'dry' }, presentation: { id: 'pr1', kind: 'unit', description: 'Saco sem conteúdo', defaultContent: null, baseQuantity: null } } });
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('t06.no-content')).toBeVisible();
  await expect(page.getByTestId('op.item-add')).toHaveCount(0);
});

test('[T06-AC06] código desconhecido e dígito inválido não adicionam item', async ({ page }) => {
  await appT06(page, { status: 200, body: { status: 'not_found' } });
  await page.getByTestId('code-reader.input').fill('2000001000014'); await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('op.message')).toHaveAttribute('data-kind', 'unknown');
  await page.getByTestId('code-reader.input').fill('2000001000015'); await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('op.message')).toHaveAttribute('data-kind', 'invalid');
  await expect(page.getByTestId('oplist.item')).toHaveCount(0);
});

test('[T06-AC07] PACKAGE exige quantidade inteira positiva por embalagem e aceita validade vazia', async ({ page }) => {
  await appT06(page, { status: 200, body: { status: 'found', product: { id: 'pkg', name: 'Queijo muçarela', baseUnit: 'g', controlMode: 'package', storageType: 'refrigerated' }, presentation: { id: 'pkg-pres', kind: 'unit', description: 'Porção', defaultContent: null, baseQuantity: null } } });
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('t06.item')).toHaveAttribute('data-type', 'newpkg');
  await expect(page.getByTestId('op.item-add')).toBeDisabled();
  await expect(page.getByTestId('op.error-package-qty')).toBeVisible();
  await page.getByTestId('op.package-qty').fill('350');
  await expect(page.getByTestId('op.error-package-qty')).toHaveCount(0);
  await expect(page.getByTestId('op.item-add')).toBeEnabled();
});

test('[T06-AC08] local de tipo diferente avisa e continua permitindo adicionar', async ({ page }) => {
  await fixtureT06(page);
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('op.location-warning')).toBeVisible();
  await expect(page.getByTestId('op.item-add')).toBeEnabled();
});

test('[T06-AC09] sem local padrão exige escolher local', async ({ page }) => {
  await appT06(page, { status: 200, body: { status: 'found', product: { id: 'p1', name: 'Arroz', baseUnit: 'g', controlMode: 'bulk', storageType: 'dry' }, presentation: { id: 'pr1', kind: 'unit', description: 'Saco 500 g', defaultContent: 500, baseQuantity: 500 } } }, { ok: true }, { name: 'Terminal', locations: [{ id: 'dry', name: 'Estoque seco', storageType: 'dry' }] });
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('op.location')).toHaveValue('');
  await expect(page.getByTestId('op.item-add')).toBeDisabled();
});

test('[T06-AC10] valor opcional e formato inválido mostra error-value', async ({ page }) => {
  await fixtureT06(page);
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  await page.getByTestId('op.value').fill('189.90');
  await expect(page.getByTestId('op.error-value')).toBeVisible();
  await page.getByTestId('op.value').fill('189,90');
  await expect(page.getByTestId('op.error-value')).toHaveCount(0);
});

test('[T06-AC11] revisão desabilita sem itens e lista todos os itens', async ({ page }) => {
  await fixtureT06(page);
  await expect(page.getByTestId('op.go-review')).toBeDisabled();
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  await page.getByTestId('op.item-add').click();
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  await page.getByTestId('op.qty').fill('2'); await page.getByTestId('op.item-add').click();
  await expect(page.getByTestId('op.go-review')).toBeEnabled(); await page.getByTestId('op.go-review').click();
  await expect(page.getByTestId('t06.review')).toContainText('2 itens');
  await expect(page.getByTestId('oplist.item')).toHaveCount(2);
  await expect(page.getByTestId('oplist.item').nth(0)).toContainText('1 caixas × 27');
  await expect(page.getByTestId('oplist.item').nth(1)).toContainText('2 caixas × 27');
  await page.getByTestId('oplist.remove').nth(0).click();
  await expect(page.getByTestId('oplist.item')).toHaveCount(1);
  await expect(page.getByTestId('op.confirm')).toBeEnabled();
});

test('[T06-AC12] vários itens passam por uma única confirmação', async ({ page }) => {
  await appT06(page, { status: 200, body: { status: 'found', product: { id: 'p1', name: 'Arroz', baseUnit: 'g', controlMode: 'bulk', storageType: 'dry' }, presentation: { id: 'pr1', kind: 'unit', description: 'Saco 500 g', defaultContent: 500, baseQuantity: 500 } } });
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter'); await page.getByTestId('op.item-add').click();
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter'); await page.getByTestId('op.qty').fill('2'); await page.getByTestId('op.item-add').click();
  await page.getByTestId('op.go-review').click(); await page.getByTestId('op.confirm').click();
  await page.getByTestId('t02.employee').click(); await page.getByTestId('t02.continue').click();
  await expect(page.getByTestId('t03.operation')).toContainText('2 item(ns)');
  const calls = []; page.on('request', request => { if (request.url().endsWith('/terminal/operations/confirm')) calls.push(request); });
  await expect(page.getByTestId('t03.confirm')).toBeDisabled();
  await page.keyboard.type('1234'); await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t06.success')).toBeVisible();
  await expect(page.getByTestId('t06.success-item')).toHaveCount(2);
  expect(calls).toHaveLength(1);
});

test('[T06-AC13] recusa, rede e 503 não registram entrada', async ({ page }) => {
  await appT06(page, { status: 200, body: { status: 'found', product: { id: 'p1', name: 'Arroz', baseUnit: 'g', controlMode: 'bulk', storageType: 'dry' }, presentation: { id: 'pr1', kind: 'unit', description: 'Saco 500 g', defaultContent: 500, baseQuantity: 500 } } }, { ok: false, reason: 'denied' });
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter'); await page.getByTestId('op.item-add').click(); await page.getByTestId('op.go-review').click(); await page.getByTestId('op.confirm').click(); await page.getByTestId('t02.employee').click(); await page.getByTestId('t02.continue').click(); await page.keyboard.type('0000'); await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t03.message')).toHaveAttribute('data-kind', 'denied'); await expect(page.getByTestId('t06.success')).toHaveCount(0);
});

test('[T06-AC13] 503 e falha de conexão exibem mensagens T03 sem sucesso', async ({ page }) => {
  await appT06(page, { status: 200, body: { status: 'found', product: { id: 'p1', name: 'Arroz', baseUnit: 'g', controlMode: 'bulk', storageType: 'dry' }, presentation: { id: 'pr1', kind: 'unit', description: 'Saco 500 g', defaultContent: 500, baseQuantity: 500 } } }, { status: 503, body: { reason: 'unavailable' } });
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter'); await page.getByTestId('op.item-add').click(); await page.getByTestId('op.go-review').click(); await page.getByTestId('op.confirm').click(); await page.getByTestId('t02.employee').click(); await page.getByTestId('t02.continue').click(); await page.keyboard.type('1234'); await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t03.message')).toHaveAttribute('data-kind', 'unavailable');
  await page.route('http://api.test/terminal/operations/confirm', route => route.abort());
  await page.keyboard.type('1234'); await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t03.message')).toHaveAttribute('data-kind', 'network'); await expect(page.getByTestId('t06.success')).toHaveCount(0);
});

test('[T06-AC14] sucesso de embalagens PACKAGE lista itens, responsável e etiquetas JG', async ({ page }) => {
  await appT06(page, { status: 200, body: { status: 'found', product: { id: 'pkg', name: 'Queijo muçarela', baseUnit: 'g', controlMode: 'package', storageType: 'refrigerated' }, presentation: { id: 'pkg-pres', kind: 'unit', description: 'Porção', defaultContent: null, baseQuantity: null } } }, { ok: true, packageCodes: ['JG-000201', 'JG-000202'] });
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('t06.item')).toHaveAttribute('data-type', 'newpkg');
  await page.getByTestId('op.package-qty').fill('350');
  await page.getByTestId('op.package-add').click();
  await page.getByTestId('op.package-qty').nth(1).fill('425');
  await page.getByTestId('op.item-add').click(); await page.getByTestId('op.go-review').click(); await page.getByTestId('op.confirm').click(); await page.getByTestId('t02.employee').click(); await page.getByTestId('t02.continue').click(); await page.keyboard.type('1234'); await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t06.success')).toContainText('Marta Lima');
  await expect(page.getByTestId('t06.success-item')).toContainText('Queijo muçarela');
  await expect(page.getByTestId('t06.success-item')).toContainText('2 embalagem(ns)');
  await expect(page.getByTestId('t06.codes')).toContainText('JG-000201');
  await expect(page.getByTestId('t06.codes')).toContainText('JG-000202');
  await expect(page.getByTestId('t06.print-labels')).toContainText('Imprimir 2 etiquetas');
});

test('[T06-AC15] remover item remove somente o item selecionado', async ({ page }) => {
  await fixtureT06(page);
  await page.getByTestId('code-reader.input').fill(bulkCode); await page.getByTestId('code-reader.input').press('Enter'); await page.getByTestId('op.item-add').click(); await page.getByTestId('op.go-review').click();
  await expect(page.getByTestId('oplist.item')).toHaveCount(1); await page.getByTestId('oplist.remove').click(); await expect(page.getByTestId('oplist.item')).toHaveCount(0); await expect(page.getByTestId('op.confirm')).toHaveCount(0);
});
