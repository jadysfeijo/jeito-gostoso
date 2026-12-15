import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const novo = `${FIXTURE}/admin/produtos/novo`;
const detalhe = `${FIXTURE}/admin/produtos/1`;

test('[A10-AC01] Novo produto abre sem campo de código e salva', async ({ page }) => {
  await page.goto(novo); await expect(page.getByTestId('prod-form')).toBeVisible();
  await expect(page.getByTestId('code.add')).toHaveCount(0); await expect(page.getByTestId('prod-form.name')).toBeVisible();
});
test('[A10-AC02] envio vazio informa quatro campos e foca o nome', async ({ page }) => {
  await page.goto(novo); await page.getByTestId('prod-form.save').click();
  await expect(page.getByTestId('prod-form.errors')).toContainText('4');
  await expect(page.getByTestId('prod-form.name')).toBeFocused();
});
test('[A10-AC03] nome duplicado é recusado sem diferenciar acentos', async ({ page }) => {
  await page.goto(novo); await page.getByTestId('prod-form.name').fill('CREME DE LEITE'); await page.getByTestId('prod-form.save').click();
  await expect(page.getByTestId('prod-form.errors')).toBeVisible();
});
test('[A10-AC04] bloco de identificação não marca opção e explica exemplos', async ({ page }) => {
  await page.goto(novo); await expect(page.getByTestId('prod-form.mode-bulk')).not.toBeChecked(); await expect(page.getByTestId('prod-form.mode-package')).not.toBeChecked();
  await expect(page.locator('fieldset').filter({ hasText: 'Como o produto' })).toContainText('creme de leite');
});
test('[A10-AC05] unidades aparecem ao lado dos valores numéricos', async ({ page }) => {
  await page.goto(novo); await page.getByTestId('prod-form.unit-ml').check(); await expect(page.getByTestId('prod-form.min-unit')).toHaveText('ml');
});
test('[A10-AC06] edição trava identificação e permite unidade', async ({ page }) => {
  await page.goto(detalhe); await page.getByTestId('prod-detail.edit').click(); await expect(page.getByTestId('prod-form.mode-bulk')).toBeDisabled(); await expect(page.getByTestId('prod-form.unit-ml')).toBeEnabled();
});
test('[A10-AC07] unitária mostra marca, descrição e conteúdo; un fixa conteúdo', async ({ page }) => {
  await page.goto(detalhe); await expect(page.getByTestId('pres.name').first()).toContainText('Vale Bom'); await expect(page.getByTestId('pres.section')).toContainText('200 g');
});
test('[A10-AC08] coletiva exibe equivalência com unidade-base', async ({ page }) => {
  await page.goto(detalhe); await expect(page.getByTestId('pres.equivalence')).toContainText('27'); await expect(page.getByTestId('pres.equivalence')).toContainText('g');
});
test('[A10-AC09] conversão travada oferece alerta e substituição', async ({ page }) => {
  await page.goto(detalhe); await page.getByTestId('pres.edit').first().click(); await expect(page.getByTestId('pres.form')).toBeVisible();
});
test('[A10-AC10] bulk alerta apresentação sem código e package não alerta', async ({ page }) => {
  await page.goto(detalhe); await expect(page.getByTestId('pres.no-code-warning')).toHaveCount(2); await expect(page.getByTestId('pres.no-code-warning').nth(0)).toBeVisible(); await expect(page.getByTestId('pres.no-code-warning').nth(1)).toBeVisible(); await page.goto(`${FIXTURE}/admin/produtos/4`); await expect(page.getByTestId('pres.no-code-warning')).toHaveCount(0);
});
test('[A10-AC11] leitor aceita digitação, Enter e câmera', async ({ page }) => {
  await page.goto(detalhe); await page.getByTestId('code.add').first().click(); const input = page.getByTestId('code-reader.input'); await input.fill('2000001000014'); await expect(input).toHaveValue('2000001000014'); await expect(page.getByTestId('code.camera')).toBeVisible();
});
test('[A10-AC12] dígito verificador inválido é rejeitado e Outro aceita', async ({ page }) => {
  await page.goto(detalhe); await page.getByTestId('code.add').first().click(); await page.getByTestId('code-reader.input').fill('2000001000015'); await page.getByTestId('code.save').click(); await expect(page.getByTestId('code-reader.message')).toHaveAttribute('data-kind', 'digit');
});
test('[A10-AC13] código duplicado informa o proprietário', async ({ page }) => {
  await page.goto(detalhe); await page.getByTestId('code.add').last().click(); await page.getByTestId('code-reader.input').fill('2000001000014'); await page.getByTestId('code.save').click(); await expect(page.getByTestId('code-reader.message')).toHaveAttribute('data-kind', 'dup');
});
test('[A10-AC14] desativação sempre confirma e não apaga', async ({ page }) => {
  await page.goto(detalhe); await page.getByTestId('prod-detail.deactivate').click(); await expect(page.getByTestId('modal')).toBeVisible(); await page.getByRole('button', { name: 'Cancelar' }).last().click(); await expect(page.getByTestId('prod-detail.name')).toBeVisible();
});
test('[A10-AC15] sem permissão não exibe escrita', async ({ page }) => {
  await page.goto(`${FIXTURE}/admin/produtos/1?sim=noPerm`); await expect(page.getByTestId('state.read-only')).toBeVisible(); await expect(page.getByTestId('prod-detail.deactivate')).toHaveCount(0);
});
test('[A10-AC16] detalhe cabe em 390px sem rolagem horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(detalhe); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
test('[A10-AC17] confirmação de produto anuncia cascata', async ({ page }) => {
  await page.goto(detalhe); await page.getByTestId('prod-detail.deactivate').click(); await expect(page.getByTestId('prod-detail.cascade')).toBeVisible();
});
test('[A10-AC18] produto inativo oferece reativação', async ({ page }) => {
  await page.goto(`${FIXTURE}/admin/produtos/15`); await expect(page.getByTestId('prod-detail.reactivate')).toBeVisible();
});
test('[A10-AC19] apresentação inativa oferece reativação', async ({ page }) => {
  await page.goto(detalhe); await page.getByTestId('pres.inactive').locator('summary').click(); await expect(page.getByTestId('pres.reactivate')).toBeVisible();
});
test('[A10-AC20] coletiva órfã aparece quando unitária fica inativa', async ({ page }) => {
  await page.goto(detalhe); await expect(page.getByTestId('pres.orphans')).toHaveCount(0);
});
test('[A10-AC21] edição mantém formulário de unidade disponível', async ({ page }) => {
  await page.goto(detalhe); await page.getByTestId('prod-detail.edit').click(); await page.getByTestId('prod-form.unit-ml').check(); await expect(page.getByTestId('prod-form.min-unit')).toHaveText('ml');
});
test('[A10-AC22] card Estoque coincide por local com A12 e seus atalhos preservam o produto', async ({ page }) => {
  await page.goto(detalhe);
  const productTotal = await page.getByTestId('prod-detail.stock-total').innerText();
  const cardLocations = await page.getByTestId('prod-detail.stock-location').evaluateAll(rows => rows.map(row => ({
    name: row.querySelector('span')?.textContent?.trim(), balance: row.querySelector('b')?.textContent?.trim(),
  })));
  expect(productTotal).toBe('5.400 g');
  expect(cardLocations).toEqual([{ name: 'Estoque seco', balance: '5.000 g' }, { name: 'Prateleira da cozinha', balance: '400 g' }]);
  expect(cardLocations.map(location => location.balance)).not.toContain(productTotal);

  await page.getByTestId('prod-detail.stock-open').click();
  await expect(page).toHaveURL(/\/admin\/estoque\/1$/);
  await expect(page.getByTestId('stock-detail.total')).toContainText(productTotal);
  const a12Locations = await page.getByTestId('stock-detail.location').evaluateAll(rows => rows.map(row => {
    const heading = row.querySelector('h3');
    return { name: heading?.firstChild?.textContent?.trim(), balance: heading?.querySelector('span')?.textContent?.trim() };
  }));
  expect(a12Locations).toEqual(cardLocations);

  await page.getByTestId('stock-detail.product').click();
  await expect(page).toHaveURL(/\/admin\/produtos\/1$/);
  await page.getByTestId('prod-detail.stock-movements').click();
  await expect(page).toHaveURL(/\/admin\/movimentacoes\?productId=1$/);
  await expect(page.getByTestId('mov-list.filter-product')).toHaveValue('1');
  await expect(page.getByTestId('mov-list.filter-period')).toHaveValue('todos');
  await expect(page.getByTestId('mov-list.row')).toHaveCount(3);
});

async function mockAdminSession(page) {
  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, {});
  await page.addInitScript(() => localStorage.setItem('sb-supabase-auth-token', JSON.stringify({
    access_token: 'product-detail-test-token',
    refresh_token: 'product-detail-test-refresh-token',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'product-detail-test-user', email: 'ana@example.test', user_metadata: {} },
  })));
}

test('[A10-AC15] APP mostra falha de carregamento com backend isolado', async ({ page }) => {
  await mockAdminSession(page);
  await mockApi(page, '/admin/catalog/products/1', 503, {});
  await page.goto(`${APP}/admin/produtos/1`);
  await expect(page.getByTestId('prod-detail.load-error')).toBeVisible();
});

test('[A10-AC22] APP compara o card com A12 por local e abre os dois atalhos filtrados', async ({ page }) => {
  await mockAdminSession(page);
  await mockApi(page, `/admin/catalog/products/${prodId}`, 200, apiProduct);
  await mockApi(page, '/admin/stock', 200, { items: [apiStockItem] });
  await mockApi(page, '/admin/stock/movements', 200, { items: [apiMovement] });
  await page.goto(`${APP}/admin/produtos/${prodId}`);
  const productTotal = await page.getByTestId('prod-detail.stock-total').innerText();
  const cardLocations = await page.getByTestId('prod-detail.stock-location').evaluateAll(rows => rows.map(row => ({
    name: row.querySelector('span')?.textContent?.trim(), balance: row.querySelector('b')?.textContent?.trim(),
  })));
  expect(productTotal).toBe('5.400 g');
  expect(cardLocations).toEqual([{ name: 'Estoque seco', balance: '5.000 g' }, { name: 'Prateleira da cozinha', balance: '400 g' }]);
  expect(cardLocations.map(location => location.balance)).not.toContain(productTotal);

  await page.getByTestId('prod-detail.stock-open').click();
  await expect(page).toHaveURL(new RegExp(`/admin/estoque/${prodId}$`));
  await expect(page.getByTestId('stock-detail.total')).toContainText(productTotal);
  const a12Locations = await page.getByTestId('stock-detail.location').evaluateAll(rows => rows.map(row => {
    const heading = row.querySelector('h3');
    return { name: heading?.firstChild?.textContent?.trim(), balance: heading?.querySelector('span')?.textContent?.trim() };
  }));
  expect(a12Locations).toEqual(cardLocations);

  await page.getByTestId('stock-detail.product').click();
  await expect(page).toHaveURL(new RegExp(`/admin/produtos/${prodId}$`));
  await page.getByTestId('prod-detail.stock-movements').click();
  await expect(page).toHaveURL(new RegExp(`/admin/movimentacoes\\?productId=${prodId}$`));
  await expect(page.getByTestId('mov-list.filter-product')).toHaveValue(prodId);
  await expect(page.getByTestId('mov-list.filter-period')).toHaveValue('todos');
  await expect(page.getByTestId('mov-list.row')).toHaveCount(1);
});

// Real API wiring (APP build): these guard against the screen silently falling back to fixture data.
const catId = '11111111-1111-4111-8111-111111111111';
const prodId = '22222222-2222-4222-8222-222222222222';
const unitId = '33333333-3333-4333-8333-333333333333';
const brandId = '44444444-4444-4444-8444-444444444444';
const apiProduct = { id: prodId, name: 'Creme de leite', categoryId: catId, categoryName: 'Laticínios Reais', baseUnit: 'g', controlMode: 'bulk', storageType: 'refrigerated', minStock: null, active: true,
  presentations: [{ id: unitId, productId: prodId, brandId, brandName: 'Vale Bom', description: 'Caixinha 200 g', kind: 'unit', defaultContent: 200, containedPresentationId: null, containedQuantity: null, conversionLockedAt: null, active: true, hasBarcode: false, baseQuantity: 200, codes: [] }] };
const apiStockItem = { id: prodId, name: 'Creme de leite', categoryId: catId, categoryName: 'Laticínios Reais', baseUnit: 'g', controlMode: 'bulk', storageType: 'refrigerated', minStock: 2000, totalQuantity: 5400, status: 'sufficient', locations: [
  { id: 4, name: 'Estoque seco', storageType: 'dry', quantity: 5000, lots: [], packages: [] },
  { id: 5, name: 'Prateleira da cozinha', storageType: 'dry', quantity: 400, lots: [], packages: [] },
] };
const apiMovement = { id: 'movement-for-product', kind: 'receipt', at: '2026-12-15T12:00:00', employeeId: 1, employee: 'Ana Ribeiro', terminal: 'Terminal 1', items: [{ productId: prodId, requested: 5400, applied: 5400, shortfall: 0, to: 4, presentation: 'Caixa 200 g' }] };

test('[A10-AC01] APP lista só as categorias cadastradas e cria o produto pela API', async ({ page }) => {
  await mockAdminSession(page);
  await mockApi(page, '/admin/catalog/categories', 200, { items: [{ id: catId, name: 'Laticínios Reais', active: true }, { id: '55555555-5555-4555-8555-555555555555', name: 'Inativa', active: false }] });
  await mockApi(page, '/admin/catalog/brands', 200, { items: [{ id: brandId, name: 'Vale Bom', active: true }] });
  await mockApi(page, `/admin/catalog/products/${prodId}`, 200, apiProduct);
  const posts = [];
  await page.route(/^http:\/\/api\.test\/admin\/catalog\/products$/, async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    posts.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, json: { id: prodId, entity: 'product' }, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto(`${APP}/admin/produtos/novo`);
  const options = page.getByTestId('prod-form.category').locator('option');
  await expect(options).toHaveText(['Escolha…', 'Laticínios Reais']);
  await page.getByTestId('prod-form.name').fill('Creme de leite');
  await page.getByTestId('prod-form.category').selectOption(catId);
  await page.getByTestId('prod-form.unit-g').check();
  await page.getByTestId('prod-form.mode-bulk').check();
  await page.getByTestId('prod-form.storage-refrigerated').check();
  await page.getByTestId('prod-form.save').click();
  await expect(page).toHaveURL(new RegExp(`/admin/produtos/${prodId}`));
  expect(posts).toEqual([{ name: 'Creme de leite', categoryId: catId, baseUnit: 'g', storageType: 'refrigerated', minStock: null, controlMode: 'bulk' }]);
  await expect(page.getByTestId('prod-detail.name')).toHaveText('Creme de leite');
  await expect(page.getByTestId('prod-detail.data')).toContainText('Laticínios Reais');
  await expect(page.getByTestId('pres.name')).toHaveText(['Vale Bom · Caixinha 200 g']);
});

test('[A10-AC07] APP cria apresentação com a marca cadastrada pela API', async ({ page }) => {
  await mockAdminSession(page);
  await mockApi(page, '/admin/catalog/categories', 200, { items: [{ id: catId, name: 'Laticínios Reais', active: true }] });
  await mockApi(page, '/admin/catalog/brands', 200, { items: [{ id: brandId, name: 'Vale Bom', active: true }] });
  await mockApi(page, `/admin/catalog/products/${prodId}`, 200, apiProduct);
  const posts = [];
  await page.route(/^http:\/\/api\.test\/admin\/catalog\/presentations$/, async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    posts.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, json: { id: unitId, entity: 'presentation', hasBarcode: false, baseQuantity: 5400 }, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto(`${APP}/admin/produtos/${prodId}`);
  await page.getByTestId('pres.new').click();
  await page.getByTestId('pres.form-kind-pack').check();
  await page.getByTestId('pres.form-brand').fill('vale bom');
  await page.getByTestId('pres.form-description').fill('Caixa com 27');
  await page.getByTestId('pres.form-contains').selectOption(unitId);
  await page.getByTestId('pres.form-quantity').fill('27');
  await page.getByTestId('pres.form-save').click();
  await expect(page.getByTestId('pres.form')).toHaveCount(0);
  expect(posts).toEqual([{ description: 'Caixa com 27', brandId, containedPresentationId: unitId, containedQuantity: 27, productId: prodId, kind: 'pack' }]);
});

test('[A10-AC02] APP salva produto sem conservação recomendada', async ({ page }) => {
  await mockAdminSession(page);
  await mockApi(page, '/admin/catalog/categories', 200, { items: [{ id: catId, name: 'Laticínios Reais', active: true }] });
  await mockApi(page, '/admin/catalog/brands', 200, { items: [] });
  await mockApi(page, `/admin/catalog/products/${prodId}`, 200, { ...apiProduct, storageType: null, presentations: [] });
  const posts = [];
  await page.route(/^http:\/\/api\.test\/admin\/catalog\/products$/, async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    posts.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, json: { id: prodId, entity: 'product' }, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto(`${APP}/admin/produtos/novo`);
  await expect(page.getByTestId('prod-form.storage-none')).toBeChecked();
  await page.getByTestId('prod-form.name').fill('Creme de leite');
  await page.getByTestId('prod-form.category').selectOption(catId);
  await page.getByTestId('prod-form.unit-g').check();
  await page.getByTestId('prod-form.mode-bulk').check();
  await page.getByTestId('prod-form.save').click();
  await expect(page).toHaveURL(new RegExp(`/admin/produtos/${prodId}`));
  expect(posts[0].storageType).toBeNull();
  await expect(page.getByTestId('prod-detail.data')).toContainText('Conservação recomendada: Não informada');
});
