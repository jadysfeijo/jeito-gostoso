import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const list = '/admin/funcionarios';
const detail = id => `/admin/funcionarios/${id}`;

async function mockSession(page) {
  await page.addInitScript(() => localStorage.setItem('sb-supabase-auth-token', JSON.stringify({
    access_token: 'employee-detail-test-token',
    refresh_token: 'employee-detail-test-refresh-token',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'employee-detail-test-user', email: 'ana@example.test', user_metadata: {} },
  })));
}

test('[A04-AC01] valida cadastro vazio e não cria funcionário', async ({ page }) => {
  await page.goto(FIXTURE + detail('novo'));
  await page.getByRole('button', { name: 'Criar funcionário' }).click();
  await expect(page.getByText('Informe o nome do funcionário.')).toBeVisible();
  await expect(page.getByTestId('emp-new.name')).toHaveAttribute('aria-invalid', 'true');
  await expect(page).toHaveURL(/\/admin\/funcionarios\/novo$/);
});

test('[A04-AC02] cria funcionário e abre detalhe com checklist e nome', async ({ page }) => {
  await page.goto(FIXTURE + detail('novo'));
  await page.getByTestId('emp-new.name').fill('  Joana   da Silva  ');
  await page.getByRole('button', { name: 'Criar funcionário' }).click();
  await expect(page.getByTestId('emp-detail.name')).toHaveText('Joana da Silva');
  await expect(page.getByTestId('emp-detail.checklist')).toBeVisible();
});

test('[A04-AC03] atualiza checklist ao conceder perfil e configurar PIN sem recarregar', async ({ page }) => {
  await page.goto(FIXTURE + detail('novo'));
  await page.getByTestId('emp-new.name').fill('Joana');
  await page.getByRole('button', { name: 'Criar funcionário' }).click();
  await page.getByTestId('emp-detail.grant-role').click();
  await page.getByRole('button', { name: 'Salvar perfil' }).click();
  await expect(page.getByTestId('emp-detail.checklist')).toContainText('Perfil atribuído');
  await page.getByTestId('emp-detail.configure-pin').click();
  await page.locator('input[type=password]').nth(0).fill('0429');
  await page.locator('input[type=password]').nth(1).fill('0429');
  await page.getByRole('button', { name: 'Salvar PIN' }).click();
  await expect(page.getByTestId('emp-detail.checklist')).toContainText('Cadastro completo');
});

test('[A04-AC04] exige confirmação ao desativar e não exige ao reativar', async ({ page }) => {
  await page.goto(FIXTURE + detail('3'));
  await page.getByTestId('emp-detail.deactivate').click();
  await expect(page.getByText('Desativar Juliana Prado?')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByTestId('emp-detail.deactivate')).toBeVisible();
  await page.goto(FIXTURE + detail('11'));
  await expect(page.getByTestId('emp-detail.reactivate')).toBeVisible();
  await page.getByTestId('emp-detail.reactivate').click();
  await expect(page.getByTestId('emp-detail.deactivate')).toBeVisible();
});

test('[A04-AC05] mostra alerta e badge Inativo após desativar', async ({ page }) => {
  await page.goto(FIXTURE + detail('3'));
  await page.getByTestId('emp-detail.deactivate').click();
  await page.getByRole('button', { name: 'Desativar funcionário' }).click();
  await expect(page.getByTestId('emp-detail.inactive-alert')).toBeVisible();
  await expect(page.getByTestId('emp-detail.badges')).toContainText('Inativo');
});

test('[A04-AC06] mantém modal aberto e estado inalterado em falha de servidor', async ({ page }) => {
  await isolateBackend(page);
  await mockSession(page);
  await mockApi(page, '/admin/me', 200, {});
  await mockApi(page, '/admin/employees/emp-04/active', 503, {});
  await mockApi(page, '/admin/employees/emp-04', 200, { id: 'emp-04', displayName: 'Pessoa Teste', active: true, roles: [], hasPin: false });
  await page.goto(APP + detail('emp-04'));
  await page.getByTestId('emp-detail.deactivate').click();
  await page.getByRole('button', { name: 'Desativar funcionário' }).click();
  await expect(page.getByTestId('modal.error')).toBeVisible();
  await expect(page.getByTestId('emp-detail.modal')).toBeVisible();
  await expect(page.getByTestId('emp-detail.deactivate')).toBeVisible();
  await expect(page.getByTestId('emp-detail.inactive-alert')).toHaveCount(0);
});

test('[A04-AC07] mantém Editar nome desabilitado', async ({ page }) => {
  await page.goto(FIXTURE + detail('3'));
  await expect(page.getByTestId('emp-detail.edit-name')).toBeDisabled();
});

test('[A04-AC08] remove checklist ao sair e não o restaura ao reabrir', async ({ page }) => {
  await page.goto(FIXTURE + detail('novo'));
  await page.getByTestId('emp-new.name').fill('Joana');
  await page.getByRole('button', { name: 'Criar funcionário' }).click();
  const id = new URL(page.url()).pathname.split('/').at(-1);
  await page.getByRole('link', { name: '‹ Funcionários' }).click();
  await page.getByRole('link', { name: 'Juliana Prado' }).click();
  await expect(page.getByTestId('emp-detail.checklist')).toHaveCount(0);
  await page.goto(FIXTURE + detail(id));
  await expect(page.getByTestId('emp-detail.checklist')).toHaveCount(0);
});

