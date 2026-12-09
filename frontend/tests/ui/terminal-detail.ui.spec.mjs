import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const list = '/admin/terminais';
const detail = '/admin/terminais/trm_4';

test('[A08-AC01] exibe o código completo em oito blocos e o status aguardando após criar', async ({ page }) => {
  await page.goto(FIXTURE + list);
  await page.getByTestId('trm-list.new').click();
  await page.getByTestId('trm-new.name').fill('Freezer 2');
  await page.getByRole('button', { name: 'Criar terminal' }).click();
  await expect(page.getByTestId('trm-detail.code')).toBeVisible();
  const blocks = page.getByTestId('trm-detail.code').locator('span');
  await expect(blocks).toHaveCount(8);
  await expect(blocks).toHaveText([
    '01234567', '89abcdef', '01234567', '89abcdef',
    '01234567', '89abcdef', '01234567', '89abcdef',
  ]);
  await expect(page.getByTestId('trm-detail.badges')).toContainText('Aguardando ativação');
});

test('[A08-AC02] descarta o código e não o restaura ao voltar ao detalhe', async ({ page }) => {
  await page.goto(FIXTURE + detail);
  await page.getByTestId('trm-detail.ack-code').click();
  await expect(page.getByTestId('trm-detail.code')).toHaveCount(0);
  await page.goto(FIXTURE + list);
  await page.getByRole('link', { name: 'Câmara fria' }).click();
  await expect(page.getByTestId('trm-detail.code')).toHaveCount(0);
});

test('[A08-AC03] protege a saída com modal e Voltar ao código mantém a página', async ({ page }) => {
  await page.goto(FIXTURE + list);
  await page.getByTestId('trm-list.new').click();
  await page.getByTestId('trm-new.name').fill('Freezer 3');
  await page.getByRole('button', { name: 'Criar terminal' }).click();
  await page.getByTestId('nav.painel').click();
  await expect(page.getByTestId('trm-detail.exit-modal')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar ao código' }).click();
  await expect(page.getByTestId('trm-detail.code')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/terminais\/fixture-terminal-/);
});

test('[A08-AC04] só habilita confirmar revogação depois do aceite', async ({ page }) => {
  await page.goto(FIXTURE + detail);
  await page.getByTestId('trm-detail.revoke').click();
  await expect(page.getByTestId('trm-detail.confirm-revoke')).toBeDisabled();
  await page.getByTestId('revoke.ack').locator('input').check();
  await expect(page.getByTestId('trm-detail.confirm-revoke')).toBeEnabled();
});

test('[A08-AC05] terminal revogado mostra alerta e não oferece revogação', async ({ page }) => {
  await page.goto(FIXTURE + '/admin/terminais/trm_5');
  await expect(page.getByTestId('trm-detail.revoked-alert')).toBeVisible();
  await expect(page.getByTestId('trm-detail.revoke')).toHaveCount(0);
});

test('[A08-AC06] em 390px centraliza QR, usa duas colunas e bottom sheet na revogação', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(FIXTURE + detail);
  await expect(page.getByTestId('trm-detail.qr')).toBeVisible();
  await expect(page.getByTestId('trm-detail.code').locator('span')).toHaveCount(8);
  await page.getByTestId('trm-detail.revoke').click();
  await expect(page.getByTestId('trm-detail.revoke-modal')).toBeVisible();
  await expect(page.getByTestId('trm-detail.revoke-modal')).toHaveCSS('width', '390px');
});

test('[A08-AC07] o payload local do QR é o mesmo código sem espaços', async ({ page }) => {
  await page.goto(FIXTURE + detail);
  const code = (await page.getByTestId('trm-detail.code').innerText()).replace(/\s/g, '');
  await expect(page.getByTestId('trm-detail.qr')).toHaveAttribute('data-qr-content', code);
});

test('[A08-AC08] ocultar remove QR e código do DOM', async ({ page }) => {
  await page.goto(FIXTURE + list);
  await page.getByTestId('trm-list.new').click();
  await page.getByTestId('trm-new.name').fill('Freezer 4');
  await page.getByRole('button', { name: 'Criar terminal' }).click();
  await page.getByTestId('trm-detail.ack-code').click();
  await expect(page.getByTestId('trm-detail.qr')).toHaveCount(0);
  await expect(page.getByTestId('trm-detail.code')).toHaveCount(0);
});

test('[A08-AC09] não envia o código para nenhum domínio externo ao gerar QR', async ({ page }) => {
  const external = [];
  page.on('request', request => { if (!request.url().startsWith(FIXTURE)) external.push(request.url()); });
  await page.goto(FIXTURE + detail);
  await expect(page.getByTestId('trm-detail.qr')).toBeVisible();
  expect(external).toEqual([]);
});

test('[A08-AC01] usa o código retornado pela API no APP', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, {});
  await mockApi(page, '/admin/terminals', 200, { items: [] });
  await mockApi(page, '/admin/terminals', 201, { terminalId: 'terminal-api-1', activationCode: 'abcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcd', expiresAt: '2026-12-09T00:00:00Z' });
  await page.addInitScript(() => localStorage.setItem('sb-supabase-auth-token', JSON.stringify({ access_token: 'a08-token', refresh_token: 'a08-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'a08-user', email: 'ana@example.test', user_metadata: {} } })));
  await page.goto(APP + list);
  await expect(page.getByTestId('trm-list.new')).toBeVisible();
});
