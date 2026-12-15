import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const path = '/admin/movimentacoes';
const desktop = { width: 1280, height: 800 };
const mobile = { width: 390, height: 844 };

async function expectMobileViewport(page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(mobile.width);
}

async function expectMobileLayout(page) {
  await expect(page.getByTestId('mov-list.table')).toBeHidden();
  await expect(page.getByTestId('mov-list.cards')).toBeVisible();
  await expectMobileViewport(page);
}

async function expectDesktopLayout(page) {
  await expect(page.getByTestId('mov-list.table')).toBeVisible();
  await expect(page.getByTestId('mov-list.cards')).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-15T12:00:00') });
});

test('[A13-AC01] abre nos últimos 7 dias e ordena as movimentações mais recentes primeiro', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(FIXTURE + path);
  await expectDesktopLayout(page);
  await expect(page.getByTestId('mov-list.filter-period')).toHaveValue('7');
  await expect(page.getByTestId('mov-list.row').first()).toHaveAttribute('data-id', '1014');
  await expect(page.getByTestId('mov-list.row')).toHaveCount(8);
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1009"]')).toHaveCount(0);

  await page.setViewportSize(mobile);
  await expectMobileLayout(page);
  await expect(page.getByTestId('mov-list.card')).toHaveCount(8);
  await expect(page.getByTestId('mov-list.card').first()).toHaveAttribute('data-id', '1014');
  await expect(page.locator('[data-testid="mov-list.card"][data-id="1009"]')).toHaveCount(0);
});

test('[A13-AC01] período padrão acompanha a data corrente', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00'));
  await page.goto(FIXTURE + path);

  await expect(page.getByTestId('mov-list.filter-period')).toHaveValue('7');
  await expect(page.getByTestId('mov-list.no-results')).toBeVisible();
  await expect(page.getByTestId('mov-list.row')).toHaveCount(0);
});

test('[A13-AC02] cada filtro individual restringe o histórico e filtros combinados preservam somente a interseção', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(FIXTURE + path);
  await expectDesktopLayout(page);

  await page.getByTestId('mov-list.filter-product').selectOption('13');
  await expect(page.getByTestId('mov-list.row')).toHaveCount(1);
  await expect(page.getByTestId('mov-list.row')).toHaveAttribute('data-id', '1008');
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1003"]')).toHaveCount(0);

  await page.getByTestId('mov-list.filter-product').selectOption('todos');
  await page.getByTestId('mov-list.filter-location').selectOption('5');
  await expect(page.getByTestId('mov-list.row')).toHaveCount(2);
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1010"]')).toHaveCount(1);
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1008"]')).toHaveCount(0);

  await page.getByTestId('mov-list.filter-location').selectOption('todos');
  await page.getByTestId('mov-list.filter-employee').selectOption('3');
  await expect(page.getByTestId('mov-list.row')).toHaveCount(2);
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1014"]')).toHaveCount(1);
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1005"]')).toHaveCount(0);

  await page.getByTestId('mov-list.filter-employee').selectOption('todos');
  await page.getByTestId('mov-list.filter-period').selectOption('1');
  await expect(page.getByTestId('mov-list.no-results')).toBeVisible();
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1014"]')).toHaveCount(0);

  await page.getByTestId('mov-list.filter-period').selectOption('7');
  await page.getByTestId('mov-list.filter-kind').selectOption('withdrawal');
  await expect(page.getByTestId('mov-list.row')).toHaveCount(5);
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1014"]')).toHaveCount(0);
  await page.getByTestId('mov-list.filter-destination').selectOption('1');
  await expect(page.getByTestId('mov-list.row')).toHaveCount(2);
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1003"]')).toHaveCount(1);
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1012"]')).toHaveCount(1);
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1005"]')).toHaveCount(0);
  await page.getByTestId('mov-list.clear-filters').click();
  await expect(page.getByTestId('mov-list.filter-period')).toHaveValue('7');
  await expect(page.getByTestId('mov-list.filter-kind')).toHaveValue('todos');
  await expect(page.getByTestId('mov-list.filter-product')).toHaveValue('todos');
  await expect(page.getByTestId('mov-list.filter-location')).toHaveValue('todos');
  await expect(page.getByTestId('mov-list.filter-employee')).toHaveValue('todos');
  await expect(page.getByTestId('mov-list.filter-destination')).toHaveValue('todos');
  await expect(page.getByTestId('mov-list.filter-divergence')).not.toBeChecked();
  await expect(page.getByTestId('mov-list.row')).toHaveCount(8);

  await page.setViewportSize(mobile);
  await expectMobileLayout(page);
  await page.getByTestId('mov-list.filter-product').selectOption('13');
  await expect(page.getByTestId('mov-list.card')).toHaveCount(1);
  await expect(page.getByTestId('mov-list.card')).toHaveAttribute('data-id', '1008');
  await expect(page.locator('[data-testid="mov-list.card"][data-id="1003"]')).toHaveCount(0);
  await page.getByTestId('mov-list.clear-filters').click();
  await expect(page.getByTestId('mov-list.card')).toHaveCount(8);
});

test('[A13-AC03] só com divergência exclui movimentações sem diferença', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(FIXTURE + path);
  await expectDesktopLayout(page);
  await page.getByTestId('mov-list.filter-divergence').check();
  await expect(page.getByTestId('mov-list.row')).toHaveCount(2);
  await expect(page.locator('[data-testid="mov-list.row"][data-divergence="true"]')).toHaveCount(2);
  await expect(page.getByTestId('mov.divergence')).toHaveCount(2);

  await page.setViewportSize(mobile);
  await expectMobileLayout(page);
  await expect(page.getByTestId('mov-list.card')).toHaveCount(2);
  await expect(page.locator('[data-testid="mov-list.card"][data-divergence="true"]')).toHaveCount(2);
  await expect(page.locator('[data-testid="mov-list.card"][data-id="1014"]')).toHaveCount(0);
});

test('[A13-AC04] mostra destino, motivo e origem para cada tipo de movimentação', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(FIXTURE + path);
  await expectDesktopLayout(page);
  await page.getByTestId('mov-list.filter-kind').selectOption('withdrawal');
  await expect(page.getByTestId('mov-list.table')).toContainText('Produção');
  await page.getByTestId('mov-list.filter-kind').selectOption('discard');
  await page.getByTestId('mov-list.filter-period').selectOption('todos');
  await expect(page.getByTestId('mov-list.table')).toContainText('Vencido');
  await page.getByTestId('mov-list.filter-kind').selectOption('adjust');
  await expect(page.getByTestId('mov-list.table')).toContainText('Caixa encontrada no estoque seco');
  await page.getByTestId('mov-list.filter-kind').selectOption('transfer');
  await expect(page.getByTestId('mov-list.table')).toContainText('Freezer 1 → Freezer 2');

  await page.setViewportSize(mobile);
  await expectMobileLayout(page);
  await expect(page.getByTestId('mov-list.cards')).toContainText('Freezer 1 → Freezer 2');
  await page.getByTestId('mov-list.filter-kind').selectOption('withdrawal');
  await expect(page.getByTestId('mov-list.cards')).toContainText('Produção');
  await expect(page.getByTestId('mov-list.cards')).not.toContainText('Vencido');
  await page.getByTestId('mov-list.filter-period').selectOption('1');
  await page.getByTestId('mov-list.filter-kind').selectOption('discard');
  await expect(page.getByTestId('mov-list.no-results')).toBeVisible();
});

test('[A13-AC05] detalhe mostra todos os itens de uma movimentação com as quantidades aplicadas', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(FIXTURE + path);
  await expectDesktopLayout(page);
  await page.locator('[data-testid="mov-list.row"][data-id="1008"]').getByRole('button').click();
  await expect(page.getByTestId('mov.detail')).toContainText('Retirada · 2 itens');
  await expect(page.getByTestId('mov.item')).toHaveCount(2);
  await expect(page.getByTestId('mov.item').nth(0)).toContainText('Leite integral');
  await expect(page.getByTestId('mov.item').nth(0).getByTestId('mov.item-applied')).toHaveText('Aplicado 3.000 ml');
  await expect(page.getByTestId('mov.item').nth(1)).toContainText('Refrigerante lata');
  await expect(page.getByTestId('mov.item').nth(1).getByTestId('mov.item-applied')).toHaveText('Aplicado 12 un');
  await expect(page.getByTestId('mov.item-shortfall')).toHaveCount(0);

  await page.getByRole('button', { name: 'Fechar' }).click();
  await page.setViewportSize(mobile);
  await expectMobileLayout(page);
  await page.getByTestId('mov-list.filter-divergence').check();
  await page.locator('[data-testid="mov-list.card"][data-id="1005"]').getByRole('button').click();
  await expect(page.getByTestId('mov.detail')).toBeVisible();
  await expect(page.getByTestId('mov.item-shortfall')).toContainText('Pedido 12.000 ml · aplicado 3.000 ml · diferença 9.000 ml');
  await expect.poll(() => page.getByTestId('mov.detail').evaluate(dialog => dialog.getBoundingClientRect().width)).toBeLessThanOrEqual(358);
});

test('[A13-AC05] detalhe divergente informa quantidades pedida, aplicada e a diferença', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('mov-list.filter-divergence').check();
  await page.locator('[data-testid="mov-list.row"][data-id="1005"]').getByRole('button').click();
  await expect(page.getByTestId('mov.detail')).toContainText('Leite integral');
  await expect(page.getByTestId('mov.item')).toHaveCount(1);
  await expect(page.getByTestId('mov.item-applied')).toContainText('3.000 ml');
  await expect(page.getByTestId('mov.item-shortfall')).toContainText('Pedido 12.000 ml · aplicado 3.000 ml · diferença 9.000 ml');
});

test('[A13-AC06] histórico é somente leitura e não oferece editar ou excluir', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(FIXTURE + path);
  await expectDesktopLayout(page);
  await expect(page.getByText(/editar|excluir/i)).toHaveCount(0);
  await page.getByTestId('mov-list.row').first().getByRole('button').click();
  await expect(page.getByText(/editar|excluir/i)).toHaveCount(0);
  await expect(page.getByText('Registro imutável')).toBeVisible();

  await page.getByRole('button', { name: 'Fechar' }).click();
  await page.setViewportSize(mobile);
  await expectMobileLayout(page);
  await expect(page.getByText(/editar|excluir/i)).toHaveCount(0);
  await page.getByTestId('mov-list.card').first().getByRole('button').click();
  await expect(page.getByText(/editar|excluir/i)).toHaveCount(0);
  await expect(page.getByText('Registro imutável')).toBeVisible();
});

test('[A13-AC07] filtro mantém destinos e locais inativos disponíveis', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(FIXTURE + path);
  await expectDesktopLayout(page);
  await expect(page.getByTestId('mov-list.filter-destination').locator('option', { hasText: 'Eventos (inativo)' })).toHaveCount(1);
  await expect(page.getByTestId('mov-list.filter-location').locator('option', { hasText: 'Depósito antigo (inativo)' })).toHaveCount(1);

  await page.setViewportSize(mobile);
  await expectMobileLayout(page);
  await expect(page.getByTestId('mov-list.filter-destination').locator('option', { hasText: 'Eventos (inativo)' })).toHaveCount(1);
  await expect(page.getByTestId('mov-list.filter-location').locator('option', { hasText: 'Depósito antigo (inativo)' })).toHaveCount(1);
});

test('[A13-AC07] movimentação histórica conserva destino e local inativos no resultado e no detalhe', async ({ page }) => {
  await page.setViewportSize(desktop);
  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, {});
  await page.addInitScript(() => localStorage.setItem('sb-supabase-auth-token', JSON.stringify({ access_token: 'a13-inactive-token', refresh_token: 'a13-inactive-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'a13-inactive-user', email: 'ana@example.test', user_metadata: {} } })));
  await mockApi(page, '/admin/stock/movements', 200, { items: [{
    id: 'historic-inactive', kind: 'withdrawal', at: '2026-12-09T12:15', employeeId: 3, employee: 'Juliana Prado', terminal: 'Terminal antigo', destinationId: 5, destination: 'Eventos',
    items: [{ productId: '1', requested: 3000, applied: 3000, shortfall: 0, presentation: 'Unidade', from: 6 }],
  }] });

  await page.goto(APP + path);
  await expectDesktopLayout(page);
  const row = page.locator('[data-testid="mov-list.row"][data-id="historic-inactive"]');
  await expect(row).toContainText('Depósito antigo');
  await expect(row).toContainText('Eventos');

  await page.getByTestId('mov-list.filter-location').selectOption('6');
  await expect(row).toHaveCount(1);
  await page.getByTestId('mov-list.filter-destination').selectOption('5');
  await expect(row).toHaveCount(1);
  await page.getByTestId('mov-list.filter-destination').selectOption('1');
  await expect(page.getByTestId('mov-list.no-results')).toBeVisible();

  await page.getByTestId('mov-list.filter-destination').selectOption('5');
  await row.getByRole('button').click();
  await expect(page.getByTestId('mov.detail')).toContainText('Destino');
  await expect(page.getByTestId('mov.detail')).toContainText('Eventos');
  await expect(page.getByTestId('mov.detail').getByTestId('mov.item')).toContainText('Depósito antigo');

  await page.getByRole('button', { name: 'Fechar' }).click();
  await page.setViewportSize(mobile);
  await expectMobileLayout(page);
  await expect(page.getByTestId('mov-list.card')).toContainText('Depósito antigo · Eventos');
});

test('[A13-AC08] exibe carregando, erro, vazio e sem resultados nos padrões do admin', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.goto(FIXTURE + path + '?sim=loadingPage'); await expect(page.getByTestId('mov-list.loading')).toBeVisible();
  await page.goto(FIXTURE + path + '?sim=listError'); await expect(page.getByTestId('mov-list.load-error')).toBeVisible();
  await page.goto(FIXTURE + path + '?sim=empty'); await expect(page.getByTestId('mov-list.empty')).toBeVisible();
  await page.goto(FIXTURE + path); await expectDesktopLayout(page); await page.getByTestId('mov-list.filter-kind').selectOption('discard'); await expect(page.getByTestId('mov-list.no-results')).toBeVisible();

  await page.setViewportSize(mobile);
  await page.goto(FIXTURE + path + '?sim=loadingPage'); await expect(page.getByTestId('mov-list.loading')).toBeVisible();
  await expectMobileViewport(page);
  await page.goto(FIXTURE + path + '?sim=listError'); await expect(page.getByTestId('mov-list.load-error')).toBeVisible(); await expectMobileViewport(page);
  await page.goto(FIXTURE + path + '?sim=empty'); await expect(page.getByTestId('mov-list.empty')).toBeVisible(); await expectMobileViewport(page);
  await page.goto(FIXTURE + path); await expectMobileLayout(page); await page.getByTestId('mov-list.filter-kind').selectOption('discard'); await expect(page.getByTestId('mov-list.no-results')).toBeVisible(); await expectMobileViewport(page);
});

test('[A13-AC08] APP trata 503 e 403 como erro e 401 como sessão expirada em desktop e mobile', async ({ page }) => {
  await page.setViewportSize(desktop);
  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, {});
  await page.addInitScript(() => localStorage.setItem('sb-supabase-auth-token', JSON.stringify({ access_token: 'a13-token', refresh_token: 'a13-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'a13-user', email: 'ana@example.test', user_metadata: {} } })));
  await mockApi(page, '/admin/stock/movements', 503, {}); await page.goto(APP + path); await expect(page.getByTestId('mov-list.load-error')).toBeVisible();
  await mockApi(page, '/admin/stock/movements', 403, {}); await page.goto(APP + path); await expect(page.getByTestId('mov-list.load-error')).toBeVisible();
  await page.setViewportSize(mobile);
  await page.reload();
  await mockApi(page, '/admin/stock/movements', 401, {}); await page.goto(APP + path); await expect(page.getByTestId('state.session-expired')).toBeVisible();
  await expectMobileViewport(page);
});
