import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const path = '/admin/funcionarios';
const firstPage = [
  'Ana Ribeiro', 'Bruno Alves', 'Carlos Menezes', 'Diego Ferreira',
  'Fernanda Rocha', 'Juliana Prado', 'Lucas Barbosa', 'Marta Lima',
];
const secondPage = ['Patrícia Gomes', 'Rafael Souza', 'Sônia Matos', 'Thiago Nunes'];
const names = page => page.getByTestId('emp-list.row').getByRole('link');

test('[A03-AC01] pagina os doze funcionários em ordem alfabética', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await expect(page.getByTestId('emp-list.count')).toHaveText('12 funcionários');
  await expect(page.getByTestId('emp-list.row')).toHaveCount(8);
  await expect(names(page)).toHaveText(firstPage);
  await expect(page.getByRole('button', { name: 'Anterior' })).toBeDisabled();
  await page.getByRole('button', { name: 'Próxima' }).click();
  await expect(names(page)).toHaveText(secondPage);
  await expect(page.getByRole('button', { name: 'Próxima' })).toBeDisabled();
});

test('[A03-AC02] busca sem diferenciar acentos ou maiúsculas', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const search = page.getByTestId('emp-list.search');
  await search.pressSequentially('sonia');
  await expect(names(page)).toHaveText(['Sônia Matos']);
  await search.fill('SONIA');
  await expect(names(page)).toHaveText(['Sônia Matos']);
  await search.fill('zzz');
  await expect(page.getByTestId('emp-list.no-results')).toBeVisible();
  await expect(names(page)).toHaveCount(0);
});

test('[A03-AC03] combina busca, status, perfil e PIN e restaura a primeira página', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByRole('button', { name: 'Próxima' }).click();
  await expect(names(page)).toHaveText(secondPage);
  const search = page.getByTestId('emp-list.search');
  const status = page.getByTestId('emp-list.filter-status');
  const role = page.getByTestId('emp-list.filter-role');
  const pin = page.getByTestId('emp-list.filter-pin');
  await status.selectOption('ativos');
  await expect(page.getByRole('button', { name: 'Anterior' })).toBeDisabled();
  await role.selectOption('operator');
  await pin.selectOption('sem');
  await expect(names(page)).toHaveText(['Juliana Prado', 'Rafael Souza']);
  await search.fill('rafa');
  await expect(names(page)).toHaveText(['Rafael Souza']);
  await pin.selectOption('com');
  await expect(page.getByTestId('emp-list.no-results')).toBeVisible();
  await page.getByTestId('emp-list.clear-filters').click();
  for (const field of [search, status, role, pin]) await expect(field).toHaveValue('');
  await expect(names(page)).toHaveText(firstPage);
  await expect(page.getByTestId('emp-list.clear-filters')).toHaveCount(0);
});

test('[A03-AC04] inclui somente funcionários sem nenhum papel', async ({ page }) => {
  await page.goto(FIXTURE + path);
  await page.getByTestId('emp-list.filter-role').selectOption({ label: 'Sem perfil' });
  await expect(names(page)).toHaveText(['Bruno Alves']);
  await expect(page.getByTestId('emp-list.row').locator('jg-badge')).toHaveText(['Ativo', 'Sem perfil', 'Sem PIN']);
});

test('[A03-AC05] mantém os nomes e as ações das duas páginas em cards a 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(FIXTURE + path);
  const cards = page.getByTestId('emp-list.cards');
  await expect(page.getByTestId('emp-list.table')).toBeHidden();
  await expect(cards).toBeVisible();
  for (const expected of [firstPage, secondPage]) {
    await expect(cards.getByRole('link')).toHaveText(expected);
    const actions = cards.getByTestId('emp-list.row-actions');
    // The trigger shows the design-system 'more' icon; its accessible name is checked below.
    await expect(actions).toHaveCount(expected.length);
    for (const [index, name] of expected.entries()) {
      await expect(actions.nth(index)).toBeVisible();
      await expect(actions.nth(index)).toHaveAccessibleName('Ações para ' + name);
    }
    if (expected === firstPage) await page.getByRole('button', { name: 'Próxima' }).click();
  }
  await cards.getByRole('button', { name: 'Ações para Sônia Matos' }).click();
  await expect(page.getByRole('menuitem', { name: 'Reativar' })).toBeVisible();
});

test('[A03-AC06] alterna as ações por PIN e status e restaura o foco com Escape', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const menu = page.getByRole('menu');
  const details = menu.getByRole('menuitem', { name: 'Ver detalhes' });
  for (const [index, [name, pin, status]] of [
    ['Bruno Alves', 'Configurar PIN', 'Desativar'],
    ['Ana Ribeiro', 'Substituir PIN', 'Desativar'],
    ['Sônia Matos', 'Configurar PIN', 'Reativar'],
    ['Thiago Nunes', 'Substituir PIN', 'Reativar'],
  ].entries()) {
    if (index === 2) await page.getByRole('button', { name: 'Próxima' }).click();
    const button = page.getByRole('button', { name: 'Ações para ' + name });
    await button.focus();
    await button.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(details).toBeFocused();
    await expect(menu.getByTestId('row-menu.pin')).toHaveText(pin);
    await expect(menu.getByRole('menuitem', { name: status })).toBeEnabled();
    await expect(menu.getByRole('menuitem', { name: status === 'Desativar' ? 'Reativar' : 'Desativar' })).toHaveCount(0);
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByTestId('row-menu.permissions')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  }
});

async function expectReadOnly(page) {
  await expect(page.getByTestId('state.read-only')).toContainText('Somente consulta');
  await expect(page.getByTestId('emp-list.new')).toBeDisabled();
  await page.getByTestId('emp-list.table').getByTestId('emp-list.row-actions').first().click();
  const items = await page.getByRole('menuitem').all();
  await expect(page.getByRole('menuitem')).toHaveCount(4);
  await expect(items[0]).toHaveText('Ver detalhes');
  await expect(items[0]).toBeEnabled();
  for (const item of items.slice(1)) await expect(item).toBeDisabled();
  await items[0].click();
  await expect(page).toHaveURL(/\/admin\/funcionarios\/[^/]+$/);
}

test('[A03-AC07] permite apenas navegar aos detalhes no fixture de somente consulta', async ({ page }) => {
  await page.goto(FIXTURE + path + '?sim=noPerm');
  await expectReadOnly(page);
});

test('[A03-AC08] usa a cor --text-2 nos nomes inativos', async ({ page }) => {
  await page.goto(FIXTURE + path);
  const color = await page.getByTestId('emp-list.table').evaluate(table => {
    const sample = document.createElement('span');
    sample.style.color = 'var(--text-2)';
    table.append(sample);
    const expected = getComputedStyle(sample).color;
    sample.remove();
    return expected;
  });
  await expect(names(page).first()).not.toHaveCSS('color', color);
  await page.getByTestId('emp-list.filter-status').selectOption('inativos');
  await expect(names(page)).toHaveText(['Sônia Matos', 'Thiago Nunes']);
  for (const name of await names(page).all()) await expect(name).toHaveCSS('color', color);
});

async function mockSession(page) {
  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, {});
  await page.addInitScript(() => localStorage.setItem('sb-supabase-auth-token', JSON.stringify({
    access_token: 'employee-list-test-token',
    refresh_token: 'employee-list-test-refresh-token',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'employee-list-test-user', email: 'ana@example.test', user_metadata: {} },
  })));
}

const items = [{ id: '123', displayName: 'Ana Ribeiro', active: true, roles: ['administrator'], hasPin: true }];

test('[A03-AC07] respeita uma resposta de listagem de somente consulta', async ({ page }) => {
  await mockSession(page);
  await mockApi(page, '/admin/employees', 200, { items, canManage: false });
  await page.goto(APP + path);
  await expectReadOnly(page);
});

test('[A03-AC07] oculta ações e dados se a listagem retornar 403', async ({ page }) => {
  await mockSession(page);
  await mockApi(page, '/admin/employees', 403, {});
  await page.goto(APP + path);
  await expect(page.getByRole('alert')).toHaveText('Acesso restrito a administradores.');
  await expect(page.getByTestId('emp-list.new')).toBeDisabled();
  await expect(page.getByTestId('emp-list.table')).toHaveCount(0);
});

test('[A03-AC07] bloqueia novas ações quando a sessão expira com 401', async ({ page }) => {
  await mockSession(page);
  await mockApi(page, '/admin/employees', 401, {});
  await page.goto(APP + path);
  const modal = page.getByTestId('state.session-expired');
  await expect(modal).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal).toBeVisible();
  await expect(page.getByTestId('emp-list.new')).toBeDisabled();
  await expect(page.getByTestId('emp-list.table')).toHaveCount(0);
});

test('[A03-AC01] permite tentar novamente após 503 e exibe os dados recuperados', async ({ page }) => {
  await mockSession(page);
  await mockApi(page, '/admin/employees', 503, {});
  await page.goto(APP + path);
  await expect(page.getByTestId('state.load-error')).toBeVisible();
  await expect(page.getByTestId('emp-list.new')).toBeDisabled();
  await mockApi(page, '/admin/employees', 200, { items });
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByTestId('emp-list.count')).toHaveText('1 funcionários');
  await expect(names(page)).toHaveText(['Ana Ribeiro']);
  await expect(page.getByTestId('emp-list.new')).toBeEnabled();
});
