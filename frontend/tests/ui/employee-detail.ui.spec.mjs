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
  const detailUrl = page.url();
  const navigations = [];
  const recordNavigation = frame => {
    if (frame === page.mainFrame()) navigations.push(frame.url());
  };
  page.on('framenavigated', recordNavigation);

  try {
    await page.getByTestId('emp-detail.grant-role').click();
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    await expect(page.getByTestId('emp-detail.checklist')).toContainText('Perfil atribuído');
    await expect(page).toHaveURL(detailUrl);
    expect(navigations).toEqual([]);

    await page.getByTestId('emp-detail.configure-pin').click();
    await page.getByTestId('pin.new').fill('0429');
    await page.getByTestId('pin.confirm').fill('0429');
    await page.getByRole('button', { name: 'Salvar PIN' }).click();
    await expect(page.getByTestId('emp-detail.checklist')).toContainText('Cadastro completo');
    await expect(page).toHaveURL(detailUrl);
    expect(navigations).toEqual([]);
  } finally {
    page.off('framenavigated', recordNavigation);
  }
});

test('[A04-AC03] PIN inválido não conclui o checklist nem navega', async ({ page }) => {
  await page.goto(FIXTURE + detail('novo'));
  await page.getByTestId('emp-new.name').fill('Joana');
  await page.getByRole('button', { name: 'Criar funcionário' }).click();
  await page.getByTestId('emp-detail.grant-role').click();
  await page.getByRole('button', { name: 'Salvar perfil' }).click();
  const detailUrl = page.url();
  const navigations = [];
  const recordNavigation = frame => {
    if (frame === page.mainFrame()) navigations.push(frame.url());
  };
  page.on('framenavigated', recordNavigation);

  try {
    await page.getByTestId('emp-detail.configure-pin').click();
    await page.getByTestId('pin.new').fill('0429');
    await page.getByTestId('pin.confirm').fill('1111');
    await page.getByRole('button', { name: 'Salvar PIN' }).click();
    await expect(page.getByTestId('modal.error')).toBeVisible();
    await expect(page.getByTestId('emp-detail.checklist')).not.toContainText('Cadastro completo');
    await expect(page).toHaveURL(detailUrl);
    expect(navigations).toEqual([]);
  } finally {
    page.off('framenavigated', recordNavigation);
  }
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
  await page.getByRole('main').getByRole('link', { name: 'Funcionários' }).click();
  await page.getByRole('link', { name: 'Juliana Prado' }).click();
  await expect(page.getByTestId('emp-detail.checklist')).toHaveCount(0);
  await page.goto(FIXTURE + detail(id));
  await expect(page.getByTestId('emp-detail.checklist')).toHaveCount(0);
});

test('[A05-AC01] concede operador a funcionário sem papel e mostra sucesso', async ({ page }) => {
  await page.goto(FIXTURE + detail('5'));
  const operator = page.getByTestId('emp-detail.role.operator');
  await operator.check();
  await expect(operator).toBeChecked();
  await expect(page.getByTestId('emp-detail.role-row.operator')).toContainText('Concedido');
  await expect(page.getByRole('status')).toContainText('Perfil concedido');
});

test('[A05-AC02] reverte switch e mostra erro na linha quando o servidor falha', async ({ page }) => {
  await isolateBackend(page);
  await mockSession(page);
  await mockApi(page, '/admin/me', 200, {});
  await mockApi(page, '/admin/employees/emp-a05/role', 503, {});
  await mockApi(page, '/admin/employees/emp-a05', 200, { id: 'emp-a05', displayName: 'Pessoa A05', active: true, roles: [], hasPin: false });
  await page.goto(APP + detail('emp-a05'));
  const operator = page.getByTestId('emp-detail.role.operator');
  // The mocked 503 resolves immediately, so the UI can roll the native
  // switch back before Playwright's `check()` postcondition is evaluated.
  // A click exercises the same user interaction without incorrectly
  // requiring the optimistic state to outlive the failed request.
  await operator.click();
  await expect(operator).not.toBeChecked();
  await expect(page.getByTestId('emp-detail.role-row.operator')).toContainText('Não foi possível salvar. Tente de novo.');
  await expect(operator).toHaveAttribute('aria-describedby', 'emp-detail.role-error.operator');
  await expect(page.getByRole('status')).toContainText('Não foi possível salvar o perfil');
});

test('[A05-AC03] pede confirmação para remover administrador e cancelar mantém o papel', async ({ page }) => {
  await page.goto(FIXTURE + detail('1'));
  const administrator = page.getByTestId('emp-detail.role.administrator');
  await administrator.uncheck();
  await expect(page.getByTestId('emp-detail.modal')).toContainText('Remover seu perfil de Administrador?');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(administrator).toBeChecked();
  await expect(page.getByTestId('emp-detail.modal')).toHaveCount(0);
});

test('[A05-AC04] mantém dois papéis ligados ao mesmo tempo', async ({ page }) => {
  await page.goto(FIXTURE + detail('5'));
  await page.getByTestId('emp-detail.role.operator').check();
  await page.getByTestId('emp-detail.role.stock_manager').check();
  await expect(page.getByTestId('emp-detail.role.operator')).toBeChecked();
  await expect(page.getByTestId('emp-detail.role.stock_manager')).toBeChecked();
  await expect(page.getByTestId('emp-detail.permissions')).toContainText('Concedido');
});

test('[A05-AC05] desabilita o interruptor enquanto grava', async ({ page }) => {
  await isolateBackend(page);
  await mockSession(page);
  await mockApi(page, '/admin/me', 200, {});
  await mockApi(page, '/admin/employees/emp-a05-busy/role', 200, {});
  await page.route('http://api.test/admin/employees/emp-a05-busy/role', async route => {
    await new Promise(resolve => setTimeout(resolve, 300));
    await route.fulfill({ status: 200, json: {}, headers: {
      'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    } });
  });
  await mockApi(page, '/admin/employees/emp-a05-busy', 200, { id: 'emp-a05-busy', displayName: 'Pessoa A05', active: true, roles: [], hasPin: false });
  await page.goto(APP + detail('emp-a05-busy'));
  const operator = page.getByTestId('emp-detail.role.operator');
  await operator.check();
  await expect(operator).toBeDisabled();
});

test('[A06-AC01] usa campos de senha numéricos para o PIN novo e confirmação', async ({ page }) => {
  await page.goto(FIXTURE + detail('3'));
  await page.getByTestId('emp-detail.configure-pin').click();
  for (const field of ['pin.new', 'pin.confirm']) {
    await expect(page.getByTestId(field)).toHaveAttribute('type', 'password');
    await expect(page.getByTestId(field)).toHaveAttribute('inputmode', 'numeric');
  }
});

test('[A06-AC02] descarta caracteres não numéricos ao digitar o novo PIN', async ({ page }) => {
  await page.goto(FIXTURE + detail('3'));
  await page.getByTestId('emp-detail.configure-pin').click();
  await page.getByTestId('pin.new').pressSequentially('12a4');
  await expect(page.getByTestId('pin.new')).toHaveValue('124');
});

test('[A06-AC03] valida tamanho e confirmação sem gravar PIN inválido', async ({ page }) => {
  await page.goto(FIXTURE + detail('3'));
  await page.getByTestId('emp-detail.configure-pin').click();
  await page.getByTestId('pin.new').fill('123');
  await page.getByTestId('pin.confirm').fill('123');
  await page.getByRole('button', { name: 'Salvar PIN' }).click();
  await expect(page.getByTestId('modal.error')).toHaveText('O PIN precisa ter 4 números.');
  await page.getByTestId('pin.new').fill('1234');
  await page.getByTestId('pin.confirm').fill('1235');
  await page.getByRole('button', { name: 'Salvar PIN' }).click();
  await expect(page.getByTestId('modal.error')).toHaveText('Os PINs não conferem. Digite o mesmo PIN nos dois campos.');
  await expect(page.getByTestId('emp-detail.modal')).toBeVisible();
  await expect(page.getByTestId('emp-detail.badges')).toContainText('Sem PIN');
});

test('[A06-AC04] configura PIN e atualiza os dois badges e a ação do card', async ({ page }) => {
  await page.goto(FIXTURE + detail('3'));
  await page.getByTestId('emp-detail.configure-pin').click();
  await page.getByTestId('pin.new').fill('1234');
  await page.getByTestId('pin.confirm').fill('1234');
  await page.getByRole('button', { name: 'Salvar PIN' }).click();
  await expect(page.getByTestId('emp-detail.badges')).toContainText('PIN configurado');
  await expect(page.locator('jg-card').filter({ hasText: 'PIN' }).getByText('PIN configurado')).toBeVisible();
  await expect(page.getByTestId('emp-detail.configure-pin')).toHaveText('Substituir PIN');
});

test('[A06-AC05] limpa os campos e mostra modal.error quando salvar falha', async ({ page }) => {
  await isolateBackend(page);
  await mockSession(page);
  await mockApi(page, '/admin/me', 200, {});
  await mockApi(page, '/admin/employees/emp-a06/pin', 503, {});
  await mockApi(page, '/admin/employees/emp-a06', 200, { id: 'emp-a06', displayName: 'Pessoa A06', active: true, roles: [], hasPin: false });
  await page.goto(APP + detail('emp-a06'));
  await page.getByTestId('emp-detail.configure-pin').click();
  await page.getByTestId('pin.new').fill('1234');
  await page.getByTestId('pin.confirm').fill('1234');
  await page.getByRole('button', { name: 'Salvar PIN' }).click();
  await expect(page.getByTestId('modal.error')).toHaveText('Não foi possível salvar o PIN. Nada foi alterado; digite-o de novo.');
  await expect(page.getByTestId('pin.new')).toHaveValue('');
  await expect(page.getByTestId('pin.confirm')).toHaveValue('');
});

test('[A06-AC06] nunca exibe o PIN salvo na tela após configurar', async ({ page }) => {
  await page.goto(FIXTURE + detail('3'));
  await page.getByTestId('emp-detail.configure-pin').click();
  await page.getByTestId('pin.new').fill('2468');
  await page.getByTestId('pin.confirm').fill('2468');
  await page.getByRole('button', { name: 'Salvar PIN' }).click();
  await expect(page.locator('body')).not.toContainText('2468');
  await expect(page.getByTestId('emp-detail.badges')).toContainText('PIN configurado');
});

test('[A06-AC07] limita cada campo a quatro dígitos', async ({ page }) => {
  await page.goto(FIXTURE + detail('3'));
  await page.getByTestId('emp-detail.configure-pin').click();
  await page.getByTestId('pin.new').pressSequentially('123456');
  await page.getByTestId('pin.confirm').pressSequentially('123456');
  await expect(page.getByTestId('pin.new')).toHaveValue('1234');
  await expect(page.getByTestId('pin.confirm')).toHaveValue('1234');
});

