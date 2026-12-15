import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const path = '/admin/produtos';
const names = page => page.getByTestId('prod-list.row').locator('td:first-child a');

test('[A09-AC01] marca Produtos no menu e mantém aria-current no detalhe e referências', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('nav.produtos')).toHaveCount(1);
  await expect(page.getByTestId('nav.produtos')).toHaveAttribute('aria-current', 'page');
  await names(page).first().click();
  await expect(page).toHaveURL(/\/admin\/produtos\/\d+$/);
  await expect(page.getByTestId('nav.produtos')).toHaveAttribute('aria-current', 'page');
  await page.getByTestId('nav.produtos').click();
  await page.getByTestId('prod-list.refs').click();
  await expect(page).toHaveURL(/\/admin\/produtos\/referencias$/);
  await expect(page.getByTestId('nav.produtos')).toHaveAttribute('aria-current', 'page');
});

test('[A09-AC02] exibe somente os 14 produtos ativos por padrão', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('prod-list.count')).toHaveText('14 produtos ativos');
  await expect(page.getByTestId('prod-list.row')).toHaveCount(8);
  await expect(page.getByTestId('prod-list.row').filter({ hasText: 'Farinha de trigo' })).toHaveCount(0);
});

test('[A09-AC03] busca ignorando acentos e maiúsculas e retorna à página 1', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByRole('button', { name: '2', exact: true }).click();
  await page.getByTestId('prod-list.search').fill('LEITE');
  await expect(page.getByTestId('prod-list.count')).toHaveText('3 resultados de 15');
  await expect(names(page)).toHaveText(['Creme de leite', 'Leite condensado', 'Leite integral']);
  await expect(page.getByTestId('prod-list.pagination').getByRole('button', { name: 'Anterior' })).toBeDisabled();
  await page.getByTestId('prod-list.search').fill('mucarela');
  await expect(names(page)).toHaveText(['Queijo muçarela']);
});

test('[A09-AC04] aplica cada filtro, combina filtros e limpa restaurando Ativos', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('prod-list.filter-category').selectOption('1');
  await expect(names(page)).toHaveText(['Creme de leite', 'Leite condensado', 'Leite integral', 'Queijo muçarela']);
  await page.getByTestId('prod-list.filter-mode').selectOption('bulk');
  await expect(names(page)).toHaveText(['Creme de leite', 'Leite condensado', 'Leite integral']);
  await page.getByTestId('prod-list.filter-storage').selectOption('refrigerated');
  await expect(names(page)).toHaveText(['Leite integral']);
  await page.getByTestId('prod-list.filter-status').selectOption('');
  await expect(page.getByTestId('prod-list.count')).toHaveText('1 resultados de 15');
  await page.getByTestId('prod-list.clear-filters').click();
  await expect(page.getByTestId('prod-list.filter-status')).toHaveValue('ativos');
  await expect(page.getByTestId('prod-list.count')).toHaveText('14 produtos ativos');
  await page.getByTestId('prod-list.filter-status').selectOption('inativos');
  await expect(names(page)).toHaveText(['Farinha de trigo']);
});

test('[A09-AC05] mostra apresentações ativas e sem código somente em bulk', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const cream = page.getByTestId('prod-list.row').filter({ hasText: 'Creme de leite' });
  await expect(cream).toContainText('3');
  await expect(cream).toContainText('1 sem código');
  await page.getByTestId('prod-list.filter-mode').selectOption('package');
  await expect(page.getByTestId('prod-list.row').filter({ hasText: 'Queijo muçarela' })).not.toContainText('sem código');
});

test('[A09-AC06] abre A10 ao clicar no nome do produto', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await names(page).first().click();
  await expect(page).toHaveURL(/\/admin\/produtos\/\d+$/);
  await expect(page.getByTestId('prod-detail.name')).toBeVisible();
});

test('[A09-AC07] pagina 14 ativos em duas páginas de até oito', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('prod-list.pagination')).toBeVisible();
  await expect(page.getByTestId('prod-list.row')).toHaveCount(8);
  await page.getByTestId('prod-list.pagination').getByRole('button', { name: 'Próxima' }).click();
  await expect(page.getByTestId('prod-list.row')).toHaveCount(6);
  await expect(page.getByTestId('prod-list.pagination')).toContainText('Mostrando 9–14 de 14');
});

test('[A09-AC08] expõe testids para vazio, sem resultado, carregando, erro e somente consulta', async ({ page }) => {
  await page.goto(FIXTURE + path + '?sim=empty'); await expect(page.getByTestId('prod-list.empty')).toBeVisible();
  await page.goto(FIXTURE + path + '?q=zzz'); await expect(page.getByTestId('prod-list.no-results')).toBeVisible();
  await page.goto(FIXTURE + path + '?sim=loadingPage'); await expect(page.getByTestId('state.loading')).toBeVisible();
  await page.goto(FIXTURE + path + '?sim=listError'); await expect(page.getByTestId('state.load-error')).toBeVisible();
  await page.goto(FIXTURE + path + '?sim=noPerm'); await expect(page.getByTestId('state.read-only')).toBeVisible();
});

test('[A09-AC09] troca tabela por cards em 390px sem perder as colunas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('prod-list.table')).toBeHidden();
  const card = page.getByTestId('prod-list.card').first();
  await expect(card).toContainText('Categoria'); await expect(card).toContainText('Unidade');
  await expect(card).toContainText('Identificação'); await expect(card).toContainText('Armazenamento'); await expect(card).toContainText('Apresentações');
});

test('[A09-AC10] filtro Abaixo do mínimo é exatamente a união dos estados abaixo e sem estoque da A12', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('prod-list.filter-low').check();
  await expect(names(page)).toHaveText(['Água mineral', 'Cebola', 'Feijão carioca', 'Leite integral', 'Queijo muçarela']);
  const a09Names = await names(page).allTextContents();
  expect(a09Names).toEqual(['Água mineral', 'Cebola', 'Feijão carioca', 'Leite integral', 'Queijo muçarela']);
  await expect(page.getByTestId('prod-list.count')).toHaveText('5 resultados de 15');
  await expect(page.getByTestId('prod-list.filter-status')).toHaveValue('ativos');
  await expect(page.getByTestId('prod-list.row').filter({ hasText: 'Farinha de trigo' })).toHaveCount(0);
  await expect(page.getByTestId('prod-list.row').filter({ hasText: 'Creme de leite' })).toHaveCount(0);

  await page.goto(FIXTURE + '/admin/estoque');
  await page.getByTestId('stock-list.filter-situation').selectOption('below_minimum');
  const stockNames = page.getByTestId('stock-list.row').locator('td:first-child a');
  await expect(stockNames).toHaveText(['Água mineral', 'Leite integral', 'Queijo muçarela']);
  const belowMinimum = await stockNames.allTextContents();
  expect(await page.getByTestId('stock-list.row').evaluateAll(rows => rows.map(row => row.getAttribute('data-sit')))).toEqual(['below_minimum', 'below_minimum', 'below_minimum']);

  await page.getByTestId('stock-list.filter-situation').selectOption('out_of_stock');
  await expect(stockNames).toHaveText(['Cebola', 'Feijão carioca']);
  const outOfStock = await stockNames.allTextContents();
  expect(await page.getByTestId('stock-list.row').evaluateAll(rows => rows.map(row => row.getAttribute('data-sit')))).toEqual(['out_of_stock', 'out_of_stock']);

  expect([...belowMinimum, ...outOfStock].sort((a, b) => a.localeCompare(b, 'pt-BR'))).toEqual(a09Names);
});

test('[A09-AC11] coluna Saldo coincide com a A12 na mesma execução e não confunde outro produto', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const a09Balance = await page.getByTestId('prod-list.row').filter({ hasText: 'Creme de leite' }).getByTestId('prod-list.stock').innerText();
  expect(a09Balance).toBe('5.400 g');

  await page.goto(FIXTURE + '/admin/estoque');
  const a12Balance = await page.getByTestId('stock-list.row').filter({ hasText: 'Creme de leite' }).getByTestId('stock-list.total').innerText();
  const anotherA12Balance = await page.getByTestId('stock-list.row').filter({ hasText: 'Leite integral' }).getByTestId('stock-list.total').innerText();
  expect(a12Balance).toBe(a09Balance);
  expect(anotherA12Balance).not.toBe(a09Balance);
});

async function mockSession(page) {
  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, {});
  await page.addInitScript(() => localStorage.setItem('sb-supabase-auth-token', JSON.stringify({ access_token: 'product-test-token', refresh_token: 'product-test-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'product-test-user', email: 'ana@example.test', user_metadata: {} } })));
}

const apiItems = [{ id: '1', name: 'Leite integral', categoryId: 1, categoryName: 'Laticínios', baseUnit: 'ml', controlMode: 'bulk', storageType: 'refrigerated', active: true, activePresentations: 1, presentationsWithoutCode: 0 }];

test('[A09-AC08] usa os estados HTTP isolados do backend', async ({ page }) => {
  await mockSession(page); await mockApi(page, '/admin/catalog/products', 503, {}); await mockApi(page, '/admin/stock', 200, { items: [] }); await page.goto(APP + path);
  await expect(page.getByTestId('state.load-error')).toBeVisible();
  await mockApi(page, '/admin/catalog/products', 200, { items: apiItems, canManage: false }); await mockApi(page, '/admin/stock', 200, { items: [{ id: '1', totalQuantity: 9000, status: 'below_minimum', minStock: 12000, locations: [] }] }); await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByTestId('state.read-only')).toBeVisible(); await expect(page.getByTestId('prod-list.count')).toHaveText('1 produtos ativos');
});

test('[A09-AC08] diferencia acesso negado 403 de sessão expirada 401', async ({ page }) => {
  await mockSession(page); await mockApi(page, '/admin/catalog/products', 403, {}); await mockApi(page, '/admin/stock', 200, { items: [] }); await page.goto(APP + path);
  await expect(page.getByTestId('state.access-denied')).toBeVisible();

  await mockSession(page); await mockApi(page, '/admin/catalog/products', 401, {}); await mockApi(page, '/admin/stock', 200, { items: [] }); await page.goto(APP + path);
  await expect(page.getByTestId('state.session-expired')).toBeVisible();
});
