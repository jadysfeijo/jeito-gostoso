import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const code = '4d1102be'.repeat(8);
const location = { id: 'cold', name: 'Câmara fria', storageType: 'refrigerated', isDefault: true, active: true };
const stock = { location, items: [
  { productId: 'p1', productName: 'Creme de leite', baseUnit: 'g', controlMode: 'bulk', quantity: 4200, lots: [{ expiryDate: '2027-01-20', quantity: 2700 }, { expiryDate: null, quantity: 1500 }] },
  { productId: 'p2', productName: 'Filé de frango', baseUnit: 'g', controlMode: 'package', quantity: 1200, packages: [{ code: 'JG-000117', quantity: 800, expiryDate: '2020-01-01', presentation: 'Porção 800 g' }] },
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
  await expect(page.getByTestId('t09.product-total').first()).toContainText('4300 g');
  await expect(page.getByTestId('t09.lot').filter({ hasText: 'Validade 20/01/2027' })).toBeVisible();
  await expect(page.getByTestId('t09.lot').filter({ hasText: 'Sem validade' })).toBeVisible();
  await expect(page.getByTestId('t09.package')).toHaveAttribute('data-code', 'JG-000117');
});

test('[T09-AC04] sela lotes e embalagens vencidos', async ({ page }) => {
  await page.clock.install({ time: new Date('2030-01-01T12:00:00Z') });
  await appT09(page);
  await expect(page.getByTestId('t09.lot').filter({ hasText: 'Vencido' })).toHaveCount(1);
  await expect(page.getByTestId('t09.package').filter({ hasText: 'Vencido' })).toHaveCount(1);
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
