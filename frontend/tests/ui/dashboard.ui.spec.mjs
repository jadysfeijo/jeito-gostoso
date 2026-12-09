import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const admin = FIXTURE + '/admin';
const pendingRow = (page, kind) =>
  page.getByTestId('dash.pending-item').and(page.locator(`[data-kind="${kind}"]`));

test('[A02-AC01] shows five pending occurrences and omits the total for empty lists', async ({ page }) => {
  const total = page.getByTestId('dash.pending-total');
  await page.goto(admin);
  await expect(total).toBeVisible();
  await expect(total).toHaveAttribute('data-value', '5');
  await expect(total).toHaveText('5 ocorrências');

  await page.goto(admin + '?sim=empty');
  await expect(page.getByTestId('dash.first-steps')).toBeVisible();
  await expect(total).toHaveCount(0);
});

test('[A02-AC02] displays exactly three pending categories in order with their counts', async ({ page }) => {
  await page.goto(admin);
  const rows = page.getByTestId('dash.pending-item');
  await expect(rows).toHaveCount(3);
  const categories = [
    ['employee-without-pin', '3', 'Funcionários ativos sem PIN'],
    ['employee-without-role', '1', 'Funcionário ativo sem perfil'],
    ['terminal-pending-activation', '1', 'Terminal aguardando ativação'],
  ];
  for (const [index, [kind, count, label]] of categories.entries()) {
    const row = rows.nth(index);
    await expect(row).toBeVisible();
    await expect(row).toHaveAttribute('data-kind', kind);
    await expect(row).toHaveAttribute('data-count', count);
    await expect(row.getByText(label, { exact: true })).toBeVisible();
    await expect(row.locator('jg-badge')).toHaveText(count);
  }

  await page.goto(admin + '?sim=empty');
  await expect(page.getByTestId('dash.first-steps')).toBeVisible();
  await expect(rows).toHaveCount(0);
});

test('[A02-AC03] excludes an inactive employee without credentials from PIN and role counts', async ({ page }) => {
  await page.goto(admin + '?sim=inactiveWithoutCredentials');
  for (const [kind, count] of [['employee-without-pin', '3'], ['employee-without-role', '1']]) {
    const row = pendingRow(page, kind);
    await expect(row).toBeVisible();
    await expect(row.locator('jg-badge')).toHaveText(count);
    await expect(row).not.toContainText('Sônia');
  }
});

test('[A02-AC04] opens the employee list with active and PIN-less filters and lets the user clear them', async ({ page }) => {
  await page.goto(admin);
  await pendingRow(page, 'employee-without-pin').getByRole('link', { name: 'Configurar PIN' }).click();
  await expect(page).toHaveURL(/\/admin\/funcionarios\?/);
  await expect(page.getByTestId('emp-list.filter-status')).toHaveValue('ativos');
  await expect(page.getByTestId('emp-list.filter-pin')).toHaveValue('sem');
  const count = page.getByTestId('emp-list.count');
  await expect(count).toHaveText('3 resultados de 12');
  await page.getByTestId('emp-list.clear-filters').click();
  await expect(count).toHaveText('12 funcionários');
});

test('[A02-AC05] shows employee and terminal status counts and omits badges for empty lists', async ({ page }) => {
  const employees = page.getByTestId('dash.card-employees');
  const terminals = page.getByTestId('dash.card-terminals');
  await page.goto(admin);
  await expect(employees.locator('jg-badge')).toHaveText(['10 ativos', '2 inativos']);
  await expect(terminals.locator('jg-badge')).toHaveText(['3 ativos', '1 revogado']);

  await page.goto(admin + '?sim=empty');
  await expect(employees).toBeVisible();
  await expect(terminals).toBeVisible();
  await expect(employees.locator('jg-badge')).toHaveCount(0);
  await expect(terminals.locator('jg-badge')).toHaveCount(0);
});

test('[A02-AC06] shows first steps for empty lists and pending items for populated lists', async ({ page }) => {
  const firstSteps = page.getByTestId('dash.first-steps');
  const pending = page.getByTestId('dash.pending');
  await page.goto(admin + '?sim=empty');
  await expect(firstSteps).toBeVisible();
  await expect(firstSteps.getByRole('listitem')).toHaveCount(3);
  await expect(pending).toHaveCount(0);

  await page.goto(admin);
  await expect(pending).toBeVisible();
  await expect(firstSteps).toHaveCount(0);
});

test('[A02-AC07] keeps the sidebar hidden at 390px and closes the drawer with Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(admin);
  const sidebar = page.getByTestId('shell.sidebar');
  const drawer = page.getByTestId('shell.drawer');
  const menu = page.getByTestId('shell.menu-toggle');
  await expect(menu).toBeVisible();
  await expect(sidebar).toBeHidden();
  await expect(drawer).toBeHidden();
  await menu.click();
  await expect(drawer.and(page.locator(':modal'))).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(sidebar).toBeHidden();
});

test('[A02-AC08] collapses the desktop sidebar from 256px to 76px and expands it again', async ({ page }) => {
  await page.goto(admin);
  const sidebar = page.getByTestId('shell.sidebar');
  const collapse = page.getByTestId('shell.collapse');
  await expect(sidebar).toBeVisible();
  const width = () => sidebar.evaluate(element => element.getBoundingClientRect().width);
  await expect.poll(width).toBe(256);
  await expect(page.getByTestId('shell.menu-toggle')).toBeHidden();
  await collapse.click();
  await expect.poll(width).toBe(76);
  await expect(page.getByTestId('shell.drawer')).toBeHidden();
  await collapse.click();
  await expect.poll(width).toBe(256);
});

async function mockAdminSession(page, status = 200) {
  await isolateBackend(page);
  await mockApi(page, '/admin/me', status, status === 200 ? { email: 'ana@example.test' } : {});
  await page.addInitScript(() => {
    localStorage.setItem('sb-supabase-auth-token', JSON.stringify({
      access_token: 'dashboard-ui-test-token',
      refresh_token: 'dashboard-ui-test-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'dashboard-ui-test-user', email: 'ana@example.test', user_metadata: { full_name: 'Ana' } },
    }));
  });
}

test('[A02-AC09] denies a signed-in non-administrator and does not render the shell', async ({ page }) => {
  await mockAdminSession(page, 403);
  await page.goto(APP + '/admin');
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(page.getByTestId('state.access-denied')).toBeVisible();
  await expect(page.getByTestId('shell.sidebar')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Painel' })).toHaveCount(0);
});

test('[A02-AC10] keeps the expired-session modal open after Escape and a backdrop click', async ({ page }) => {
  await mockAdminSession(page);
  await mockApi(page, '/admin/employees', 401, { error: 'Session expired' });
  await mockApi(page, '/admin/terminals', 200, { items: [] });
  await page.goto(APP + '/admin');
  const modal = page.getByTestId('state.session-expired').and(page.locator(':modal'));
  await expect(modal).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal).toBeVisible();
  const bounds = await modal.boundingBox();
  expect(bounds.x).toBeGreaterThan(10);
  await page.mouse.click(10, 10);
  await expect(modal).toBeVisible();
  await expect(page).toHaveURL(APP + '/admin');
});

test('[A02-AC11] restores pending counts when navigating back from the empty dashboard', async ({ page }) => {
  await page.goto(admin + '?sim=empty');
  const firstSteps = page.getByTestId('dash.first-steps');
  const total = page.getByTestId('dash.pending-total');
  await expect(firstSteps).toBeVisible();
  await expect(total).toHaveCount(0);
  await page.getByTestId('dash.card-employees').getByRole('link', { name: 'Ver funcionários' }).click();
  await expect(page).toHaveURL(FIXTURE + '/admin/funcionarios');
  await page.getByTestId('shell.sidebar').getByRole('link', { name: 'Painel' }).click();
  await expect(page).toHaveURL(admin);
  await expect(total).toHaveText('5 ocorrências');
  await expect(firstSteps).toHaveCount(0);
});

test('[A02-AC11] recomputes every displayed dashboard count for a smaller dataset', async ({ page }) => {
  await mockAdminSession(page);
  const employees = Array.from({ length: 9 }, (_, index) => ({
    id: String(index + 1),
    displayName: `Funcionário ${index + 1}`,
    active: index < 8,
    hasPin: index > 0,
    roles: ['operator'],
  }));
  const terminals = [
    { id: '1', name: 'Caixa 1', status: 'active' },
    { id: '2', name: 'Caixa 2', status: 'active' },
    { id: '3', name: 'Caixa 3', status: 'awaiting_activation' },
  ];
  await mockApi(page, '/admin/employees', 200, { items: employees });
  await mockApi(page, '/admin/terminals', 200, { items: terminals });
  await page.goto(APP + '/admin');
  await expect(page.getByTestId('dash.card-employees').locator('jg-badge')).toHaveText(['8 ativos', '1 inativo']);
  await expect(page.getByTestId('dash.card-terminals').locator('jg-badge')).toHaveText(['2 ativos']);
  const total = page.getByTestId('dash.pending-total');
  await expect(total).toHaveAttribute('data-value', '2');
  await expect(total).toHaveText('2 ocorrências');
  await expect(page.getByTestId('dash.pending-item')).toHaveCount(2);
  for (const kind of ['employee-without-pin', 'terminal-pending-activation']) {
    const row = pendingRow(page, kind);
    await expect(row).toHaveAttribute('data-count', '1');
    await expect(row.locator('jg-badge')).toHaveText('1');
  }
  await expect(pendingRow(page, 'employee-without-role')).toHaveCount(0);
  await expect(page.getByTestId('dash.terminal-status').getByRole('listitem')).toHaveCount(3);
});

test('[A02-AC06] retries a 503 and shows first steps after both lists load empty', async ({ page }) => {
  await mockAdminSession(page);
  await mockApi(page, '/admin/employees', 503, { error: 'Unavailable' });
  await mockApi(page, '/admin/terminals', 200, { items: [] });
  await page.goto(APP + '/admin');
  const error = page.getByTestId('state.load-error');
  const firstSteps = page.getByTestId('dash.first-steps');
  await expect(error).toBeVisible();
  await expect(firstSteps).toHaveCount(0);
  await mockApi(page, '/admin/employees', 200, { items: [] });
  await error.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(firstSteps).toBeVisible();
  await expect(error).toHaveCount(0);
});
