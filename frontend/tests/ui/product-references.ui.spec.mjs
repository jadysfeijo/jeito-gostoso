import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const path = '/admin/produtos/referencias';
const token = { access_token: 'a11-token', refresh_token: 'a11-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'a11-user', email: 'ana@example.test', user_metadata: {} } };

test('[A11-AC01] adiciona categoria e marca válidas na lista de ativas', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('cat-refs.category-input').fill(' Congelados ');
  await page.getByTestId('cat-refs.category-add').click();
  await expect(page.getByTestId('cat-refs.category').filter({ hasText: 'Congelados' })).toContainText('Congelados');
  await page.getByTestId('cat-refs.brand-input').fill('Nova marca');
  await page.getByTestId('cat-refs.brand-input').press('Enter');
  await expect(page.getByTestId('cat-refs.brand').filter({ hasText: 'Nova marca' })).toContainText('Nova marca');
  await expect(page.getByTestId('cat-refs.categories')).toContainText('6 ativas');
});

test('[A11-AC02] recusa vazio e duplicado normalizado em categoria e marca', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('cat-refs.category-add').click();
  await expect(page.getByTestId('cat-refs.category-error')).toHaveText('Informe um nome.');
  await page.getByTestId('cat-refs.category-input').fill('  lAtIcÍnIoS  ');
  await page.getByTestId('cat-refs.category-add').click();
  await expect(page.getByTestId('cat-refs.category-error')).toHaveText('Já existe uma categoria ativa com esse nome.');
  await page.getByTestId('cat-refs.brand-input').fill(' dOnA   cLara ');
  await page.getByTestId('cat-refs.brand-add').click();
  await expect(page.getByTestId('cat-refs.brand-error')).toHaveText('Já existe uma marca ativa com esse nome.');
});

test('[A11-AC03] renomeia e ignora o próprio item, mas recusa outro nome ativo', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const category = page.getByTestId('cat-refs.category').filter({ hasText: 'Bebidas' });
  await category.getByTestId('cat-refs.category-rename').click();
  await category.getByTestId('cat-refs.category-rename-input').fill(' bebidas ');
  await category.getByTestId('cat-refs.category-rename-save').click();
  await expect(page.getByTestId('cat-refs.category-error')).toHaveCount(0);
  await category.getByTestId('cat-refs.category-rename').click();
  await category.getByTestId('cat-refs.category-rename-input').fill('Mercearia');
  await category.getByTestId('cat-refs.category-rename-save').click();
  await expect(page.getByTestId('cat-refs.category-error')).toHaveText('Já existe uma categoria ativa com esse nome.');
});

test('[A11-AC04] confirma desativação e mostra o uso de categoria e marca', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('cat-refs.category').filter({ hasText: 'Bebidas' }).getByTestId('cat-refs.category-toggle').click();
  await expect(page.getByTestId('modal')).toContainText('2 produtos usam esta categoria. Eles continuam como estão.');
  await page.getByTestId('modal.cancel').click();
  await page.getByTestId('cat-refs.brand').filter({ hasText: 'Dona Clara' }).getByTestId('cat-refs.brand-toggle').click();
  await expect(page.getByTestId('modal')).toContainText('2 apresentações usam esta marca. Elas continuam como estão.');
});

test('[A11-AC05] reativa inativo e recusa reativação com conflito de nome no APP', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const inactive = page.getByTestId('cat-refs.category').filter({ hasText: 'Padaria' });
  await inactive.getByTestId('cat-refs.category-toggle').click();
  await expect(inactive).not.toHaveClass(/inactive/);

  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, {});
  await mockApi(page, '/admin/catalog/categories', 200, { items: [{ id: 'same', name: 'Padaria', active: false }, { id: 'other', name: 'Padaria', active: true }] });
  await mockApi(page, '/admin/catalog/brands', 200, { items: [] });
  await mockApi(page, '/admin/catalog/locations', 200, { items: [] });
  await mockApi(page, '/admin/stock/destinations', 200, { items: [] });
  await mockApi(page, /\/admin\/catalog\/categories\/same(\?|$)/, 409, { error: 'duplicate' });
  await page.addInitScript(value => localStorage.setItem('sb-supabase-auth-token', JSON.stringify(value)), token);
  await page.goto(APP + path);
  const reactivation = page.waitForResponse(response =>
    response.url() === 'http://api.test/admin/catalog/categories/same'
    && response.request().method() === 'PATCH'
    && response.status() === 409,
  );
  await page.locator('[data-testid="cat-refs.category"][data-id="same"]').getByTestId('cat-refs.category-toggle').click();
  await reactivation;
  await expect(page.getByTestId('cat-refs.category-error')).toHaveText('Já existe uma categoria ativa com esse nome.');
});

test('[A11-AC06] mantém inativos visíveis aqui e não oferece Padaria no cadastro A10', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('cat-refs.category').filter({ hasText: 'Padaria' })).toContainText('Inativa');
  await page.goto(FIXTURE + '/admin/produtos/novo');
  await expect(page.getByTestId('prod-form.category').locator('option', { hasText: 'Padaria' })).toHaveCount(0);
});

test('[A11-AC07] sem permissão exibe as listas somente para consulta', async ({ page }) => {
  await page.goto(FIXTURE + path + '?sim=noPerm');
  await expect(page.getByTestId('state.read-only')).toBeVisible();
  await expect(page.getByTestId('cat-refs.category-input')).toHaveCount(0);
  await expect(page.getByTestId('cat-refs.category-toggle')).toHaveCount(0);
  await expect(page.getByTestId('cat-refs.category')).toHaveCount(6);
});

test('[A11-AC08] em 390px empilha os três cards e mantém ações acessíveis', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(FIXTURE + path);
  const cards = page.locator('.ref-card');
  await expect(cards).toHaveCount(4);
  const boxes = await cards.evaluateAll(items => items.map(item => { const r = item.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right }; }));
  expect(boxes[1].top).toBeGreaterThan(boxes[0].top);
  expect(boxes[2].top).toBeGreaterThan(boxes[1].top);
  await expect(page.getByTestId('cat-refs.category').first().getByTestId('cat-refs.category-toggle')).toBeVisible();
  await expect(page.getByTestId('cat-refs.location-input')).toBeVisible();
});

test('[A11-AC09] local exige nome único e tipo e permite editar nome e tipo', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('cat-refs.location-input').fill('Sem tipo');
  await page.getByTestId('cat-refs.location-add').click();
  await expect(page.getByTestId('cat-refs.location-error')).toHaveText('Escolha o tipo de armazenamento.');
  await page.getByTestId('cat-refs.location-input').fill('freezer 1');
  await page.getByTestId('cat-refs.location-add').click();
  await expect(page.getByTestId('cat-refs.location-error')).toHaveText('Já existe um local ativo com esse nome.');
  await page.getByTestId('cat-refs.location-input').fill('Copa');
  await page.getByTestId('cat-refs.location-type').selectOption('refrigerated');
  await page.getByTestId('cat-refs.location-add').click();
  const row = page.getByTestId('cat-refs.location').filter({ hasText: 'Copa' });
  await expect(row).toContainText('Refrigerado');
  await row.getByTestId('cat-refs.location-rename').click();
  await row.getByTestId('cat-refs.location-rename-input').fill('Copa fria');
  await row.getByTestId('cat-refs.location-rename-type').selectOption('frozen');
  await row.getByTestId('cat-refs.location-rename-save').click();
  await expect(page.getByTestId('cat-refs.location').filter({ hasText: 'Copa fria' })).toContainText('Congelado');
});

test('[A11-AC10] local mostra tipo e terminais e confirma desativação sem alterar uso', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const row = page.getByTestId('cat-refs.location').filter({ hasText: 'Estoque seco' });
  await expect(row).toContainText('Seco');
  await expect(row).toContainText('padrão de 1 terminais');
  await row.getByTestId('cat-refs.location-toggle').click();
  await expect(page.getByTestId('modal')).toContainText('1 terminal usa este local como padrão. Ele continua como está.');
  await page.getByTestId('modal.confirm').click();
  await expect(row).toContainText('Inativa');
  await expect(row).toContainText('padrão de 1 terminais');
});

test('[A11-AC11] destinos ativos aparecem na T07 em ordem alfabética e inativos ficam ocultos', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const destinationNames = await page.getByTestId('cat-refs.destination').evaluateAll(rows => rows.map(row => row.querySelector('strong')?.textContent?.trim()));
  expect(destinationNames).toEqual(['Buffet do dia', 'Cozinha', 'Delivery', 'Eventos', 'Produção']);
  await expect(page.getByTestId('cat-refs.destination').filter({ hasText: 'Produção' })).toContainText('Inativa');

  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, { name: 'Câmara fria' });
  await mockApi(page, '/terminal/stock/destinations', 200, { items: [{ id: 'z', name: 'Zebra' }, { id: 'a', name: 'Almoxarifado' }] });
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal');
  await page.getByTestId('t04.opt-withdraw').click();
  await expect(page.getByTestId('t07.destination-option')).toHaveText(['Almoxarifado', 'Zebra']);
  await expect(page.getByTestId('t07.destination-option')).not.toHaveText(['Produção']);
});

test('[A11-AC12] recusa destino duplicado entre ativos com cat-refs.destination-error', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('cat-refs.destination-input').fill(' cOzInHa ');
  await page.getByTestId('cat-refs.destination-add').click();
  await expect(page.getByTestId('cat-refs.destination-error')).toHaveText('Já existe um destino ativo com esse nome.');
  await expect(page.getByTestId('cat-refs.destination').filter({ hasText: 'Cozinha' })).toHaveCount(1);
});

test('[A11-AC13] desativar destino mantém o histórico de retiradas exibido', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const row = page.getByTestId('cat-refs.destination').filter({ hasText: 'Cozinha' });
  await expect(row).toContainText('3 retiradas');
  await row.getByTestId('cat-refs.destination-toggle').click();
  await expect(page.getByTestId('modal')).toContainText('As retiradas já registradas continuam com este destino.');
  await page.getByTestId('modal.confirm').click();
  await expect(row).toContainText('Inativa');
  await expect(row).toContainText('3 retiradas');
});
