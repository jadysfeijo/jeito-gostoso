import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const path = '/admin/estoque';
const names = page => page.getByTestId('stock-list.row').locator('td:first-child a');

test('[A12-AC01] menu Estoque abre produtos ativos e saldo total', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('nav.estoque')).toHaveCount(1);
  await expect(page.getByTestId('nav.estoque')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('stock-list.count')).toHaveText('14 produtos ativos');
  await expect(page.getByTestId('stock-list.row')).toHaveCount(8);
  await expect(page.getByTestId('stock-list.row').filter({ hasText: 'Creme de leite' })).toContainText('5.400 g');
});

test('[A12-AC02] aplica situação e nunca classifica produto sem mínimo como abaixo', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('stock-list.row').filter({ hasText: 'Carne moída' })).toHaveAttribute('data-sit', 'sufficient');
  // The list is paginated at eight rows; search the second-page product before asserting its status.
  await page.getByTestId('stock-list.search').fill('Óleo de soja');
  await expect(page.getByTestId('stock-list.row').filter({ hasText: 'Óleo de soja' })).toHaveAttribute('data-sit', 'sufficient');
  await page.getByTestId('stock-list.search').fill('');
  await page.getByTestId('stock-list.filter-situation').selectOption('below_minimum');
  await expect(names(page)).toHaveText(['Água mineral', 'Leite integral', 'Queijo muçarela']);
});

test('[A12-AC03] resumo exibe contagens e filtra ao tocar novamente limpa', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('stock-list.summary-low')).toContainText('3');
  await expect(page.getByTestId('stock-list.summary-none')).toContainText('2');
  await page.getByTestId('stock-list.summary-low').click();
  await expect(page.getByTestId('stock-list.row')).toHaveCount(3);
  await page.getByTestId('stock-list.summary-low').click();
  await expect(page.getByTestId('stock-list.row')).toHaveCount(8);
});

test('[A12-AC04] combina filtros e local troca saldo e exclui produto sem saldo', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('stock-list.filter-category').selectOption('1');
  await page.getByTestId('stock-list.filter-location').selectOption('1');
  await page.getByTestId('stock-list.filter-storage').selectOption('refrigerated');
  await expect(names(page)).toHaveText(['Leite integral', 'Queijo muçarela']);
  await expect(page.getByTestId('stock-list.row').filter({ hasText: 'Leite integral' }).getByTestId('stock-list.total')).toHaveText('9.000 ml');
  await expect(page.getByTestId('stock-list.row').filter({ hasText: 'Creme de leite' })).toHaveCount(0);
});

test('[A12-AC05] ordena sem estoque abaixo suficiente e depois por nome', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const rows = page.getByTestId('stock-list.row');
  await expect(rows.nth(0)).toHaveAttribute('data-sit', 'out_of_stock');
  await expect(rows.nth(1)).toHaveAttribute('data-sit', 'out_of_stock');
  await expect(rows.nth(2)).toHaveAttribute('data-sit', 'below_minimum');
  await expect(rows.nth(3)).toHaveAttribute('data-sit', 'below_minimum');
});

test('[A12-AC06] detalhe mostra saldo por local lotes e embalagens JG', async ({ page }) => {
  await page.goto(FIXTURE + path + '/1');
  await expect(page.getByTestId('stock-detail.name')).toHaveText('Creme de leite');
  await expect(page.getByTestId('stock-detail.location')).toHaveCount(2);
  await expect(page.getByTestId('stock-detail.lot')).toHaveCount(3);
  await page.goto(FIXTURE + path + '/4');
  await expect(page.getByTestId('stock-detail.package').first()).toContainText('JG-000118');
});

test('[A12-AC07] lotes e embalagens vencidos exibem selo Vencido', async ({ page }) => {
  await mockSession(page);
  await mockApi(page, '/admin/stock', 200, { items: [{ ...apiItem, locations: [{ id: 1, name: 'Câmara fria', storageType: 'refrigerated', quantity: 9000, lots: [{ id: 1, receivedAt: '2026-11-01', expiry: '2026-12-01', quantity: 5000 }], packages: [{ id: 2, code: 'JG-000002', receivedAt: '2026-11-01', receivedBy: 'Ana Ribeiro', expiry: '2026-12-02', quantity: 4000 }] }] }] });
  await page.goto(APP + path + '/1');
  await expect(page.getByTestId('stock-detail.lot')).toContainText('Vencido');
  await expect(page.getByTestId('stock-detail.package')).toContainText('Vencido');
});

test('[A12-AC08] Ver todas abre A13 filtrada pelo produto', async ({ page }) => {
  await page.goto(FIXTURE + path + '/1');
  await page.getByTestId('stock-detail.all-movements').click();
  await expect(page).toHaveURL(/\/admin\/movimentacoes\?productId=1$/);
});

test('[A12-AC09] ações da tela são somente leitura e não enviam mutações', async ({ page }) => {
  const mutations = [];
  await page.on('request', request => { if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method())) mutations.push(request.method()); });
  await page.goto(FIXTURE + path);
  await page.getByTestId('stock-list.row').first().locator('a').click();
  await page.getByTestId('stock-detail.all-movements').click();
  expect(mutations).toEqual([]);
});

test('[A12-AC10] exibe carregando erro vazio e sem resultados nos estados admin', async ({ page }) => {
  await page.goto(FIXTURE + path + '?sim=loadingPage'); await expect(page.getByTestId('state.loading')).toBeVisible();
  await page.goto(FIXTURE + path + '?sim=listError'); await expect(page.getByTestId('state.load-error')).toBeVisible();
  await page.goto(FIXTURE + path + '?sim=empty'); await expect(page.getByTestId('stock-list.empty')).toBeVisible();
  await page.goto(FIXTURE + path + '?q=zzz'); await expect(page.getByTestId('stock-list.no-results')).toBeVisible();
});

async function mockSession(page) {
  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, {});
  await page.addInitScript(() => localStorage.setItem('sb-supabase-auth-token', JSON.stringify({ access_token: 'stock-test-token', refresh_token: 'stock-test-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'stock-test-user', email: 'ana@example.test', user_metadata: {} } })));
}

const apiItem = { id: '1', name: 'Leite integral', categoryId: 1, categoryName: 'Laticínios', baseUnit: 'ml', controlMode: 'bulk', storageType: 'refrigerated', minStock: 12000, totalQuantity: 9000, status: 'below_minimum', locations: [] };
test('[A12-AC10] estados HTTP 503 e 401 são tratados sem vazar backend', async ({ page }) => {
  await mockSession(page); await mockApi(page, '/admin/stock', 503, {}); await page.goto(APP + path); await expect(page.getByTestId('state.load-error')).toBeVisible();
  await mockSession(page); await mockApi(page, '/admin/stock', 401, {}); await page.goto(APP + path); await expect(page.getByTestId('state.session-expired')).toBeVisible();
  await mockSession(page); await mockApi(page, '/admin/stock', 200, { items: [apiItem] }); await page.goto(APP + path); await expect(page.getByTestId('stock-list.row')).toHaveCount(1);
});
