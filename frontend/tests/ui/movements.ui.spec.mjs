import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const path = '/admin/movimentacoes';

test('[A13-AC01] abre nos últimos 7 dias e ordena as movimentações mais recentes primeiro', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('mov-list.filter-period')).toHaveValue('7');
  await expect(page.getByTestId('mov-list.row').first()).toHaveAttribute('data-id', '1014');
  await expect(page.getByTestId('mov-list.row')).toHaveCount(8);
});

test('[A13-AC02] combina filtros e limpar filtros retorna aos últimos 7 dias', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('mov-list.filter-kind').selectOption('withdrawal');
  await page.getByTestId('mov-list.filter-destination').selectOption('1');
  await expect(page.getByTestId('mov-list.row')).toHaveCount(2);
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1003"]')).toHaveCount(1);
  await expect(page.locator('[data-testid="mov-list.row"][data-id="1012"]')).toHaveCount(1);
  await page.getByTestId('mov-list.clear-filters').click();
  await expect(page.getByTestId('mov-list.filter-period')).toHaveValue('7');
  await expect(page.getByTestId('mov-list.filter-kind')).toHaveValue('todos');
  await expect(page.getByTestId('mov-list.row')).toHaveCount(8);
});

test('[A13-AC03] só com divergência exclui movimentações sem diferença', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('mov-list.filter-divergence').check();
  await expect(page.getByTestId('mov-list.row')).toHaveCount(2);
  await expect(page.locator('[data-testid="mov-list.row"][data-divergence="true"]')).toHaveCount(2);
  await expect(page.getByTestId('mov.divergence')).toHaveCount(2);
});

test('[A13-AC04] mostra destino, motivo e origem para cada tipo de movimentação', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('mov-list.filter-kind').selectOption('withdrawal');
  await expect(page.getByTestId('mov-list.table')).toContainText('Produção');
  await page.getByTestId('mov-list.filter-kind').selectOption('discard');
  await page.getByTestId('mov-list.filter-period').selectOption('todos');
  await expect(page.getByTestId('mov-list.table')).toContainText('Vencido');
  await page.getByTestId('mov-list.filter-kind').selectOption('adjust');
  await expect(page.getByTestId('mov-list.table')).toContainText('Caixa encontrada no estoque seco');
  await page.getByTestId('mov-list.filter-kind').selectOption('transfer');
  await expect(page.getByTestId('mov-list.table')).toContainText('Freezer 1 → Freezer 2');
});

test('[A13-AC05] detalhe mostra todos os itens aplicados e a divergência pedida aplicada', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('mov-list.filter-divergence').check();
  await page.locator('[data-testid="mov-list.row"][data-id="1005"]').getByRole('button').click();
  await expect(page.getByTestId('mov.detail')).toContainText('Leite integral');
  await expect(page.getByTestId('mov.item')).toHaveCount(1);
  await expect(page.getByTestId('mov.item-applied')).toContainText('3.000 ml');
  await expect(page.getByTestId('mov.item-shortfall')).toContainText('Pedido 12.000 ml · aplicado 3.000 ml · diferença 9.000 ml');
});

test('[A13-AC06] histórico é somente leitura e não oferece editar ou excluir', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await expect(page.getByText(/editar|excluir/i)).toHaveCount(0);
  await page.getByTestId('mov-list.row').first().getByRole('button').click();
  await expect(page.getByText(/editar|excluir/i)).toHaveCount(0);
  await expect(page.getByText('Registro imutável')).toBeVisible();
});

test('[A13-AC07] filtro mantém destinos e locais inativos disponíveis', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('mov-list.filter-destination').locator('option', { hasText: 'Eventos (inativo)' })).toHaveCount(1);
  await expect(page.getByTestId('mov-list.filter-location').locator('option', { hasText: 'Depósito antigo (inativo)' })).toHaveCount(1);
});

test('[A13-AC08] exibe carregando, erro, vazio e sem resultados nos padrões do admin', async ({ page }) => {
  await page.goto(FIXTURE + path + '?sim=loadingPage'); await expect(page.getByTestId('mov-list.loading')).toBeVisible();
  await page.goto(FIXTURE + path + '?sim=listError'); await expect(page.getByTestId('mov-list.load-error')).toBeVisible();
  await page.goto(FIXTURE + path + '?sim=empty'); await expect(page.getByTestId('mov-list.empty')).toBeVisible();
  await page.goto(FIXTURE + path); await page.getByTestId('mov-list.filter-kind').selectOption('discard'); await expect(page.getByTestId('mov-list.no-results')).toBeVisible();
});

test('[A13-AC08] APP trata 503 como erro e 401 como sessão expirada', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, {});
  await page.addInitScript(() => localStorage.setItem('sb-supabase-auth-token', JSON.stringify({ access_token: 'a13-token', refresh_token: 'a13-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'a13-user', email: 'ana@example.test', user_metadata: {} } })));
  await mockApi(page, '/admin/stock/movements', 503, {}); await page.goto(APP + path); await expect(page.getByTestId('mov-list.load-error')).toBeVisible();
  await page.reload();
  await mockApi(page, '/admin/stock/movements', 401, {}); await page.goto(APP + path); await expect(page.getByTestId('state.session-expired')).toBeVisible();
});
