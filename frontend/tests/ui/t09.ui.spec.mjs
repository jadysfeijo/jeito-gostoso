import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const code = '4d1102be'.repeat(8);
const location = { id: 'cold', name: 'Câmara fria', storageType: 'refrigerated', isDefault: true, active: true };
const stock = { location, items: [
  { productId: 'p1', productName: 'Creme de leite', baseUnit: 'g', controlMode: 'bulk', quantity: 4300, lots: [{ expiryDate: '2027-01-20', quantity: 2700 }, { expiryDate: '2026-01-20', quantity: 100 }, { expiryDate: null, quantity: 1500 }] },
  { productId: 'p2', productName: 'Filé de frango', baseUnit: 'g', controlMode: 'package', quantity: 1200, packages: [{ code: 'JG-000117', quantity: 800, expiryDate: '2026-12-01', presentation: 'Porção 800 g' }, { code: 'JG-000118', quantity: 400, expiryDate: null, presentation: 'Porção 400 g' }] },
] };

async function fixtureT09(page) {
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(code);
  await page.getByTestId('t01.activate').click();
  await page.getByTestId('t01.continue').click();
  await page.getByTestId('t04.opt-location').click();
  await expect(page.getByTestId('t09.screen')).toBeVisible();
}

async function appT09(page, me = { name: 'Câmara fria', defaultLocationId: 'cold', locations: [location] }, response = stock) {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, me);
  if (response) await mockApi(page, /\/terminal\/stock\/locations\/[^?]+/, 200, response);
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal');
  await page.getByTestId('t04.opt-location').click();
}

test('[T09-AC01] abre no local padrão e sem padrão oferece a escolha', async ({ page }) => {
  await fixtureT09(page);
  await expect(page.getByTestId('t09.location')).toContainText('Câmara fria');
  await appT09(page, { name: 'Terminal', locations: [{ ...location, isDefault: false }, { id: 'dry', name: 'Estoque seco', active: true }] }, null);
  await expect(page.getByTestId('t09.pick')).toBeVisible();
  await expect(page.getByTestId('t09.location-option')).toHaveCount(2);
});

test('[T09-AC02] Trocar local mostra somente locais ativos e identifica o padrão', async ({ page }) => {
  await appT09(page, {
    name: 'Câmara fria',
    defaultLocationId: 'cold',
    locations: [
      location,
      { id: 'dry', name: 'Estoque seco', storageType: 'dry', active: true },
      { id: 'retired', name: 'Local desativado', storageType: 'dry', active: false },
    ],
  });
  await page.getByTestId('t09.change-location').click();
  await expect(page.getByTestId('t09.location-option')).toHaveCount(2);
  await expect(page.getByTestId('t09.location-option').filter({ hasText: 'Local desativado' })).toHaveCount(0);
  await expect(page.getByTestId('t09.location-option').filter({ hasText: 'Câmara fria' })).toContainText('(local deste terminal)');
});

test('[T09-AC03] mostra total, lotes com validade ou sem validade e embalagens', async ({ page }) => {
  await fixtureT09(page);
  await expect(page.getByTestId('t09.product')).toHaveCount(2);
  const cream = page.getByTestId('t09.product').filter({ has: page.getByRole('heading', { name: 'Creme de leite' }) });
  const chicken = page.getByTestId('t09.product').filter({ has: page.getByRole('heading', { name: 'Filé de frango' }) });

  // The design fixture has 2,700 + 100 + 1,500 g, so the local total must be
  // 4,300 g as well. Keep this explicit to catch divergent fixture data.
  await expect(cream.getByTestId('t09.product-total')).toHaveText('Total no local: 4300 g');
  await expect(cream.getByTestId('t09.lot')).toHaveCount(3);
  await expect(cream.getByTestId('t09.lot').filter({ hasText: 'Validade 20/01/2027 · 2700 g' })).toBeVisible();
  await expect(cream.getByTestId('t09.lot').filter({ hasText: 'Validade 20/01/2026 · 100 g' })).toBeVisible();
  const noExpiryLot = cream.getByTestId('t09.lot').filter({ hasText: 'Sem validade · 1500 g' });
  await expect(noExpiryLot).toBeVisible();
  await expect(noExpiryLot).not.toContainText('Vencido');
  await expect(cream.getByTestId('t09.package')).toHaveCount(0);

  await expect(chicken.getByTestId('t09.product-total')).toHaveText('Total no local: 1200 g');
  await expect(chicken.getByTestId('t09.lot')).toHaveCount(0);
  const packageItem = chicken.getByTestId('t09.package');
  await expect(packageItem).toHaveCount(1);
  await expect(packageItem).toHaveAttribute('data-code', 'JG-000117');
  await expect(packageItem).toContainText('JG-000117 · 01/12/2026 · 800 g');
});

const expiredStock = { location, items: [
  { productId: 'p1', productName: 'Creme de leite', baseUnit: 'g', controlMode: 'bulk', quantity: 4200, lots: [
    { expiryDate: '2029-06-30', quantity: 1000 },
    { expiryDate: '2031-03-15', quantity: 2000 },
    { expiryDate: null, quantity: 1200 },
  ] },
  { productId: 'p2', productName: 'Filé de frango', baseUnit: 'g', controlMode: 'package', quantity: 1500, packages: [
    { code: 'JG-000117', quantity: 800, expiryDate: '2029-12-31', presentation: 'Porção 800 g' },
    { code: 'JG-000118', quantity: 700, expiryDate: '2030-02-01', presentation: 'Porção 700 g' },
  ] },
] };

test('[T09-AC04] sela lotes e embalagens vencidos', async ({ page }) => {
  // Hoje = 01/01/2030: lote de 30/06/2029 e embalagem de 31/12/2029 estão vencidos.
  await page.clock.install({ time: new Date('2030-01-01T12:00:00Z') });
  await appT09(page, undefined, expiredStock);
  const lots = page.getByTestId('t09.lot');
  await expect(lots).toHaveCount(3);
  await expect(lots.filter({ hasText: 'Vencido' })).toHaveCount(1);
  await expect(lots.filter({ hasText: '30/06/2029' })).toContainText('Vencido');
  // Casos negativos: lote com validade futura e lote sem validade não recebem o selo.
  await expect(lots.filter({ hasText: '15/03/2031' })).not.toContainText('Vencido');
  await expect(lots.filter({ hasText: 'Sem validade' })).not.toContainText('Vencido');
  const packages = page.getByTestId('t09.package');
  await expect(packages.filter({ hasText: 'Vencido' })).toHaveCount(1);
  await expect(page.locator('[data-testid="t09.package"][data-code="JG-000117"]')).toContainText('Vencido');
  await expect(page.locator('[data-testid="t09.package"][data-code="JG-000118"]')).not.toContainText('Vencido');
});

test('[T09-AC05] busca por nome e código ignora acentos', async ({ page }) => {
  await fixtureT09(page);
  await page.getByTestId('t09.search').fill('file');
  await expect(page.getByTestId('t09.product')).toHaveCount(1);
  await page.getByTestId('t09.search').fill('jg-000117');
  await expect(page.getByTestId('t09.package')).toBeVisible();
});

test('[T09-AC06] mostra vazio e nenhum resultado', async ({ page }) => {
  await fixtureT09(page);
  await page.getByTestId('t09.search').fill('produto inexistente');
  await expect(page.getByTestId('t09.no-results')).toContainText('Nada com');
  await appT09(page, { name: 'Terminal', defaultLocationId: 'cold', locations: [location] }, { location, items: [] });
  await expect(page.getByTestId('t09.empty')).toBeVisible();
});

test('[T09-AC07] erro de servidor oferece Tentar de novo', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, { name: 'Câmara fria', defaultLocationId: 'cold', locations: [location] });
  await mockApi(page, /\/terminal\/stock\/locations\/[^?]+/, 503, { error: 'down' });
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal'); await page.getByTestId('t04.opt-location').click();
  await expect(page.getByTestId('t09.error')).toContainText('Tentar de novo');
  await expect(page.getByTestId('t09.retry')).toBeVisible();
});

test('[T09-AC07] falta de conexão oferece Tentar de novo', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, { name: 'Câmara fria', defaultLocationId: 'cold', locations: [location] });
  await page.route(/\/terminal\/stock\/locations\/[^?]+/, route => route.abort('failed'));
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal'); await page.getByTestId('t04.opt-location').click();
  await expect(page.getByTestId('t09.error')).toHaveAttribute('data-kind', 'network');
  await expect(page.getByTestId('t09.error')).toContainText('Sem conexão');
  await expect(page.getByTestId('t09.retry')).toBeVisible();
});

test('[T09-AC08] embalagem abre detalhe e reimprimir conserva o código na T11', async ({ page }) => {
  await fixtureT09(page);
  await page.getByTestId('t09.package').click();
  await expect(page.getByTestId('t09.package-view')).toBeVisible();
  await expect(page.getByTestId('t09.package-code')).toHaveText('JG-000117');
  await page.getByTestId('t09.reprint').click();
  await expect(page.getByTestId('t11.screen')).toBeVisible();
  await expect(page.getByTestId('t11.code')).toHaveText('JG-000117');
});

test('[T09-AC09] nenhuma ação da consulta por local pede PIN', async ({ page }) => {
  await fixtureT09(page);
  await expect(page.getByText('PIN', { exact: true })).toHaveCount(0);
  await page.getByTestId('t09.package').click();
  await page.getByTestId('t09.reprint').click();
  await expect(page.getByText('PIN', { exact: true })).toHaveCount(0);
});
