import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const unitEan = '2000001000014';
const packGtin = '12000001000011';
const product = { id: 'bulk-200g', name: 'Produto BULK', baseUnit: 'g', controlMode: 'bulk', storageType: 'dry' };
const unitPresentation = { id: 'bulk-unit-200g', kind: 'unit', description: 'Unidade 200 g', brand: 'Marca BULK', defaultContent: 200, baseQuantity: 200 };
const packPresentation = { id: 'bulk-pack-27', kind: 'pack', description: 'Caixa com 27 unidades', brand: 'Marca BULK', defaultContent: null, containedQuantity: 27, baseQuantity: 5400 };

const adminSession = {
  access_token: 'qa-m2-audit-admin-token',
  refresh_token: 'qa-m2-audit-admin-refresh',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'admin-auditor', email: 'admin.audit@example.test', user_metadata: { full_name: 'Admin Auditor' } },
};

const employees = [{ id: 'employee-auditor', displayName: 'Funcionária Auditora', active: true, roles: ['stock_manager'], hasPin: true }];

async function openTerminal(page, lookupResponses) {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, { id: 'terminal-auditor', name: 'Terminal Auditoria' });
  for (const [code, status, body] of lookupResponses) {
    await mockApi(page, `/terminal/catalog/lookup?code=${code}`, status, body);
  }
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Terminal Auditoria'));
  await page.goto(APP + '/terminal');
  await expect(page.getByTestId('t04.home')).toBeVisible();
}

async function openBarcodeLink(page, confirm) {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, { id: 'terminal-auditor', name: 'Terminal Auditoria' });
  await mockApi(page, `/terminal/catalog/lookup?code=${unitEan}`, 200, { status: 'not_found' });
  await mockApi(page, '/terminal/catalog/search', 200, { items: [product] });
  await mockApi(page, /\/terminal\/catalog\/products\/bulk-200g\/presentations/, 200, { items: [unitPresentation, packPresentation] });
  await mockApi(page, '/terminal/operations/prepare', 200, { operationId: 'operation-auditor' });
  await mockApi(page, '/terminal/employees', 200, { items: employees });
  await mockApi(page, '/terminal/operations/confirm', confirm.status, confirm.body);
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Terminal Auditoria'));
  await page.goto(APP + '/terminal');
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill(unitEan);
  await page.getByTestId('t04.submit').click();
  await expect(page.getByTestId('t04.not-found')).toBeVisible();
  await expect(page.getByTestId('t04.not-found')).toContainText('Código não cadastrado');
  await page.getByTestId('t04.link').click();
  await page.getByTestId('t05.search').fill('produto bulk');
  await page.getByTestId('t05.product').click();
  await page.getByTestId('t05.presentation').filter({ hasText: 'Unidade 200 g' }).click();
  await page.getByTestId('t05.continue').click();
  await expect(page.getByTestId('t02.screen')).toHaveAttribute('data-state', 'ready');
  await expect(page.getByTestId('t02.screen')).toContainText('Quem vai autorizar?');
  await page.getByTestId('t02.employee').filter({ hasText: 'Funcionária Auditora' }).click();
  await page.getByTestId('t02.continue').click();
  await expect(page.getByTestId('t03.employee')).toHaveAttribute('data-id', 'employee-auditor');
}

test('[QA-M2-E2E-AC01] administrador configura catálogo BULK e o mesmo terminal consulta EAN unitário e GTIN coletivo', async ({ page }) => {
  // The fixture build exercises the administrator's screen flow without login.
  await page.goto(FIXTURE + '/admin/produtos/referencias');
  await page.getByTestId('cat-refs.category-input').fill('Categoria BULK');
  await page.getByTestId('cat-refs.category-add').click();
  await expect(page.getByTestId('cat-refs.category').filter({ hasText: 'Categoria BULK' })).toBeVisible();
  await page.getByTestId('cat-refs.brand-input').fill('Marca BULK');
  await page.getByTestId('cat-refs.brand-add').click();
  await expect(page.getByTestId('cat-refs.brand').filter({ hasText: 'Marca BULK' })).toBeVisible();

  await page.goto(FIXTURE + '/admin/produtos/novo');
  await page.getByTestId('prod-form.name').fill('Produto BULK');
  await page.getByTestId('prod-form.category').selectOption('1');
  await page.getByTestId('prod-form.unit-g').check();
  await page.getByTestId('prod-form.mode-bulk').check();
  await page.getByTestId('prod-form.storage-dry').check();
  await page.getByTestId('prod-form.save').click();
  await expect(page).toHaveURL(/\/admin\/produtos\/1\?created=1$/);
  await expect(page.getByTestId('pres.section')).toContainText('200 g');
  await expect(page.getByTestId('pres.equivalence')).toContainText('27');

  const lookupCodes = [];
  page.on('request', request => {
    if (request.url().startsWith('http://api.test/terminal/catalog/lookup?')) lookupCodes.push(new URL(request.url()).searchParams.get('code'));
  });
  await openTerminal(page, [
    [unitEan, 200, { status: 'found', product, presentation: unitPresentation }],
    [packGtin, 200, { status: 'found', product, presentation: packPresentation }],
  ]);
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill(unitEan);
  await page.getByTestId('t04.submit').click();
  await expect(page.getByTestId('t04.found')).toContainText('Produto BULK');
  await expect(page.getByTestId('t04.quantity')).toHaveText('200 g');

  await page.getByTestId('t04.again').click();
  await page.getByTestId('code-reader.input').fill(packGtin);
  await page.getByTestId('t04.submit').click();
  await expect(page.getByTestId('t04.found')).toContainText('Caixa com 27 unidades');
  await expect(page.getByTestId('t04.quantity')).toHaveText('5400 g');
  expect(lookupCodes).toEqual([unitEan, packGtin]);
});

test('[QA-M2-E2E-AC01] EAN inválido não consulta e indisponibilidade não inventa resultado para o catálogo BULK', async ({ page }) => {
  const lookupCodes = [];
  page.on('request', request => {
    if (request.url().startsWith('http://api.test/terminal/catalog/lookup?')) lookupCodes.push(new URL(request.url()).searchParams.get('code'));
  });
  await openTerminal(page, [[unitEan, 503, { error: 'catalog unavailable' }]]);
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill('2000001000015');
  await page.getByTestId('t04.submit').click();
  await expect(page.getByTestId('t04.message')).toHaveAttribute('data-kind', 'invalid');
  expect(lookupCodes).toEqual([]);

  await page.getByTestId('code-reader.input').fill(unitEan);
  await page.getByTestId('t04.submit').click();
  await expect(page.getByTestId('t04.message')).toHaveAttribute('data-kind', 'unavailable');
  await expect(page.getByTestId('t04.found')).toHaveCount(0);
  expect(lookupCodes).toEqual([unitEan]);
});

test('[QA-M2-E2E-AC02] apresentações BULK sem código avisam o administrador, PACKAGE não exige código e o vínculo pode ser feito depois', async ({ page }) => {
  await page.goto(FIXTURE + '/admin/produtos/1');
  await expect(page.getByTestId('pres.no-code-warning')).toHaveCount(2);
  await page.getByTestId('code.add').last().click();
  await page.getByTestId('code-reader.input').fill('4006381333931');
  await page.getByTestId('code.save').click();
  await expect(page.getByTestId('code.form')).toHaveCount(0);
  await expect(page.getByTestId('pres.no-code-warning')).toHaveCount(1);

  await page.goto(FIXTURE + '/admin/produtos/4');
  await expect(page.getByTestId('pres.no-code-warning')).toHaveCount(0);
});

test('[QA-M2-E2E-AC03] código desconhecido orienta o vínculo por gestor e só mostra sucesso após a autorização', async ({ page }) => {
  await openBarcodeLink(page, { status: 200, body: { ok: true } });
  await expect(page.getByTestId('term.name')).toHaveText('Terminal Auditoria');
  await page.keyboard.type('1234');
  await page.getByTestId('t05.confirm').click();
  await expect(page.getByTestId('t05.success')).toContainText('Funcionária Auditora');
});

test('[QA-M2-E2E-AC04] a tela identifica conversão travada e recusa código que já pertence a outra apresentação', async ({ page }) => {
  await page.goto(FIXTURE + '/admin/produtos/1');
  await expect(page.getByTestId('pres.locked')).toHaveCount(2);
  await page.getByTestId('code.add').last().click();
  await page.getByTestId('code-reader.input').fill(unitEan);
  await page.getByTestId('code.save').click();
  await expect(page.getByTestId('code-reader.message')).toHaveAttribute('data-kind', 'dup');
});

test('[QA-M2-E2E-AC05] escritas administrativas mantêm a identidade do administrador autenticado', async ({ page }) => {
  const writes = [];
  page.on('request', request => {
    if (request.method() === 'POST' && /\/admin\/catalog\/(categories|brands)$/.test(new URL(request.url()).pathname)) writes.push(request);
  });
  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, { id: 'admin-auditor' });
  await mockApi(page, '/admin/catalog/categories', 200, { items: [] });
  await mockApi(page, '/admin/catalog/brands', 200, { items: [] });
  await mockApi(page, '/admin/catalog/locations', 200, { items: [] });
  await page.addInitScript(session => localStorage.setItem('sb-supabase-auth-token', JSON.stringify(session)), adminSession);
  await page.goto(APP + '/admin/produtos/referencias');
  await expect(page.getByTestId('cat-refs.categories')).toBeVisible();
  await page.getByTestId('cat-refs.category-input').fill('Categoria auditável');
  await page.getByTestId('cat-refs.category-add').click();
  await page.getByTestId('cat-refs.brand-input').fill('Marca auditável');
  await page.getByTestId('cat-refs.brand-add').click();
  await expect.poll(() => writes.length).toBe(2);
  expect(writes.map(request => ({ path: new URL(request.url()).pathname, authorization: request.headers().authorization, body: request.postDataJSON() }))).toEqual([
    { path: '/admin/catalog/categories', authorization: 'Bearer qa-m2-audit-admin-token', body: { name: 'Categoria auditável' } },
    { path: '/admin/catalog/brands', authorization: 'Bearer qa-m2-audit-admin-token', body: { name: 'Marca auditável' } },
  ]);
});

test('[QA-M2-E2E-AC05] vínculo de código registra o contexto do terminal e o funcionário que autorizou', async ({ page }) => {
  const writes = [];
  page.on('request', request => {
    if (request.method() === 'POST' && /\/terminal\/operations\/(prepare|confirm)$/.test(new URL(request.url()).pathname)) writes.push(request);
  });
  await openBarcodeLink(page, { status: 200, body: { ok: true } });
  await expect(page.getByTestId('term.name')).toHaveText('Terminal Auditoria');
  await page.keyboard.type('1234');
  await page.getByTestId('t05.confirm').click();
  await expect(page.getByTestId('t05.success')).toContainText('Funcionária Auditora');
  await expect.poll(() => writes.length).toBe(2);
  expect(writes.map(request => ({ path: new URL(request.url()).pathname, body: request.postDataJSON() }))).toEqual([
    { path: '/terminal/operations/prepare', body: { type: 'jg_catalog_link_barcode', command: { kind: 'catalog_link_barcode', v: 1, code: unitEan, symbology: 'ean-13', presentationId: 'bulk-unit-200g' } } },
    { path: '/terminal/operations/confirm', body: { operationId: 'operation-auditor', employeeId: 'employee-auditor', pin: '1234' } },
  ]);
});

test('[QA-M2-E2E-AC05] recusa de PIN não apresenta escrita como auditada ou bem-sucedida', async ({ page }) => {
  await openBarcodeLink(page, { status: 401, body: { error: 'unauthorized' } });
  await page.keyboard.type('0000');
  await page.getByTestId('t05.confirm').click();
  await expect(page.getByTestId('t03.message')).toHaveAttribute('data-kind', 'denied');
  await expect(page.getByTestId('t05.success')).toHaveCount(0);
});
