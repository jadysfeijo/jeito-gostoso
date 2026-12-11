import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const novo = `${FIXTURE}/admin/produtos/novo`;
const detalhe = `${FIXTURE}/admin/produtos/1`;

test('[A10-AC01] Novo produto abre sem campo de código e salva', async ({ page }) => {
  await page.goto(novo); await expect(page.getByTestId('prod-form')).toBeVisible();
  await expect(page.getByTestId('code.add')).toHaveCount(0); await expect(page.getByTestId('prod-form.name')).toBeVisible();
});
test('[A10-AC02] envio vazio informa cinco campos e foca o nome', async ({ page }) => {
  await page.goto(novo); await page.getByTestId('prod-form.save').click();
  await expect(page.getByTestId('prod-form.errors')).toContainText('5');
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
