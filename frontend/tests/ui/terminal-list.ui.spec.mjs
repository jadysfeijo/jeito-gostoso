import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const path = '/admin/terminais';

test('[A07-AC01] ordena os terminais por ação e nome', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const rows = page.getByTestId('trm-list.table').getByTestId('trm-list.row');
  await expect(rows.first()).toHaveAttribute('data-status', 'pendente');
  await expect(rows.first()).toContainText('Câmara fria');
  await expect(rows.last()).toHaveAttribute('data-status', 'revogado');
  await expect(rows.last()).toContainText('Tablet antigo');
});

test('[A07-AC02] filtra somente terminais aguardando ativação', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('trm-list.filter-status').selectOption('awaiting_activation');
  const rows = page.getByTestId('trm-list.table').getByTestId('trm-list.row');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-status', 'pendente');
  await expect(rows.first()).toContainText('Câmara fria');
  await expect(page.getByTestId('trm-list.count')).toHaveText('1 resultados de 5');
});

test('[A07-AC03] omite Revogar no menu de um terminal revogado', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const row = page.getByTestId('trm-list.table').getByTestId('trm-list.row').last();
  await row.getByRole('button', { name: 'Ações para Tablet antigo' }).click();
  const menu = page.getByRole('menu', { name: 'Ações para Tablet antigo' });
  await expect(menu).toBeVisible();
  await expect(menu.getByTestId('row-menu.details')).toBeVisible();
  await expect(menu.getByTestId('row-menu.revoke')).toHaveCount(0);
});

test('[A07-AC04] troca tabela por cinco cards em viewport de 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('trm-list.table')).toBeHidden();
  await expect(page.getByTestId('trm-list.cards')).toBeVisible();
  await expect(page.getByTestId('trm-list.card')).toHaveCount(5);
  await expect(page.getByTestId('trm-list.card').first()).toContainText('Câmara fria');
  await expect(page.getByTestId('trm-list.card').last()).toContainText('Tablet antigo');
});

test('[A07-AC03] usa a resposta mockada do APP e preserva o menu do revogado', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, {});
  await mockApi(page, '/admin/terminals', 200, { items: [
    { id: '00000000-0000-0000-0000-000000000001', name: 'Câmara fria', status: 'awaiting_activation' },
    { id: '00000000-0000-0000-0000-000000000002', name: 'Tablet antigo', status: 'revoked' },
  ] });
  await page.addInitScript(() => localStorage.setItem('sb-supabase-auth-token', JSON.stringify({
    access_token: 'terminal-list-test-token', refresh_token: 'terminal-list-test-refresh-token',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'terminal-list-test-user', email: 'ana@example.test', user_metadata: {} },
  })));
  await page.goto(APP + path);
  const row = page.getByTestId('trm-list.table').getByTestId('trm-list.row').last();
  await row.getByRole('button', { name: 'Ações para Tablet antigo' }).click();
  await expect(page.getByRole('menu', { name: 'Ações para Tablet antigo' }).getByTestId('row-menu.revoke')).toHaveCount(0);
});
