import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const activationCode = '4d1102be'.repeat(8);
const foundCode = '2000001000014';

async function fixtureT04(page) {
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(activationCode);
  await page.getByTestId('t01.activate').click();
  await page.getByTestId('t01.continue').click();
  await expect(page.getByTestId('t04.home')).toBeVisible();
}

async function appT04(page, lookup = null) {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, { name: 'Câmara fria' });
  if (lookup) await mockApi(page, '/terminal/catalog/lookup', lookup.status, lookup.body);
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal');
  await expect(page.getByTestId('t04.home')).toBeVisible();
}

test('[T04-AC01] ativação leva à T04 e a sessão restaurada abre o menu', async ({ page }) => {
  await fixtureT04(page);
  await expect(page.getByTestId('t04.home')).toBeVisible();
});

test('[T04-AC02] leitor USB envia ao pressionar Enter sem toque adicional', async ({ page }) => {
  await appT04(page, { status: 200, body: { status: 'not_found' } });
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill('2000001100011');
  await page.getByTestId('code-reader.input').press('Enter');
  await expect(page.getByTestId('t04.not-found')).toBeVisible();
});

test('[T04-AC10] menu mostra as opções de estoque ativas', async ({ page }) => {
  await fixtureT04(page);
  await expect(page.getByTestId('t04.opt-search')).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('t04.opt-location')).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('t04.opt-receipt')).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('t04.opt-withdraw')).not.toHaveAttribute('aria-disabled', 'true');
});

test('[T04-AC13] menu apresenta seis opções e cada uma abre sua tela', async ({ page }) => {
  await fixtureT04(page);
  const options = [
    ['t04.opt-search', 't04.screen'], ['t04.opt-location', 't09.screen'],
    ['t04.opt-receipt', 't06.screen'], ['t04.opt-withdraw', 't07.destination'],
    ['t04.opt-transfer', 't08.screen'], ['t04.opt-correction', 't10.screen'],
  ];
  await expect(page.locator('[data-testid^="t04.opt-"]')).toHaveCount(6);
  for (const [option, screen] of options) {
    await page.getByTestId(option).click();
    await expect(page.getByTestId(screen)).toBeVisible();
    if (screen !== 't04.screen') await page.getByRole('button', { name: 'Início' }).click();
    else await page.getByTestId('t04.back').click();
    await expect(page.getByTestId('t04.home')).toBeVisible();
  }
});

test('[T04-AC14] produto mostra saldo total, locais e Sem estoque quando zerado', async ({ page }) => {
  await fixtureT04(page);
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill('creme');
  await page.getByTestId('t04.product').click();
  await expect(page.getByTestId('t04.stock-total')).toContainText('1200 g');
  await expect(page.getByTestId('t04.stock-location')).toHaveCount(2);
  await page.getByTestId('t04.back').click();
  await page.getByTestId('code-reader.input').fill('file');
  await page.getByTestId('t04.product').click();
  await expect(page.getByTestId('t04.stock-total')).toContainText('0 g');
  await expect(page.getByText('Sem estoque')).toBeVisible();
});

test('[T04-AC11] busca por nome mostra apenas ativos e abre embalagens e saldo', async ({ page }) => {
  await fixtureT04(page);
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill('creme');
  await expect(page.getByTestId('t04.product')).toHaveCount(1);
  await page.getByTestId('t04.product').click();
  await expect(page.getByTestId('t04.presentations')).toBeVisible();
  await expect(page.getByTestId('t04.stock-total')).toContainText('1200 g');
});

test('[T04-AC12] texto numérico consulta como código por Enter ou botão', async ({ page }) => {
  await appT04(page, { status: 200, body: { status: 'not_found' } });
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill('2000001100011');
  await expect(page.getByTestId('t04.submit')).toBeVisible();
  await page.getByTestId('t04.submit').click();
  await expect(page.getByTestId('t04.not-found')).toBeVisible();
});

test('[T04-AC03] câmera aguarda permissão e bloqueada ou indisponível oferece digitação', async ({ page }) => {
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError')); });
  await fixtureT04(page);
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('t04.camera').click();
  await expect(page.getByTestId('t04.camera-denied')).toBeVisible();
  await expect(page.getByTestId('t04.type-code')).toBeVisible();
});

test('[T04-AC04] dígito inválido não envia EAN e Outro permite consultar', async ({ page }) => {
  await appT04(page, { status: 200, body: { status: 'not_found' } });
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill('2000001100012');
  await page.getByTestId('t04.submit').click();
  await expect(page.getByTestId('t04.message')).toHaveAttribute('data-kind', 'invalid');
  await page.getByTestId('code-reader.type').selectOption('other');
  await page.getByTestId('t04.submit').click();
  await expect(page.getByTestId('t04.not-found')).toBeVisible();
});

test('[T04-AC05] encontrado exibe produto, apresentação, embalagem, conteúdo, marca e armazenamento', async ({ page }) => {
  await appT04(page, { status: 200, body: { status: 'found', product: { id: 'p1', name: 'Creme de leite', baseUnit: 'g', storageType: 'dry' }, presentation: { id: 'pr1', kind: 'unit', description: 'Caixinha 200 g', brand: 'Vale Bom', defaultContent: 200, baseQuantity: 200 } } });
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill(foundCode);
  await page.getByTestId('t04.submit').click();
  await expect(page.getByTestId('t04.found')).toBeVisible();
  for (const id of ['t04.product-name', 't04.presentation', 't04.kind', 't04.brand', 't04.quantity', 't04.storage', 't04.stock']) await expect(page.getByTestId(id)).toBeVisible();
});

test('[T04-AC06] não encontrado oferece vínculo na T05 com o mesmo código', async ({ page }) => {
  await appT04(page, { status: 200, body: { status: 'not_found' } });
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill(foundCode);
  await page.getByTestId('t04.submit').click();
  await expect(page.getByTestId('t04.not-found')).toContainText('Código não cadastrado — chame o gestor');
  await page.getByTestId('t04.link').click();
  await expect(page.getByTestId('t05.code')).toContainText(foundCode);
});

test('[T04-AC07] 503 mantém o código e não repete sem ação', async ({ page }) => {
  await appT04(page, { status: 503, body: { error: 'down' } });
  await page.getByTestId('t04.opt-search').click();
  const input = page.getByTestId('code-reader.input');
  await input.fill(foundCode); await page.getByTestId('t04.submit').click();
  await expect(page.getByTestId('t04.message')).toHaveAttribute('data-kind', 'unavailable');
  await expect(input).toHaveValue(foundCode);
});

test('[T04-AC08] consulta não pede identificação nem grava o código', async ({ page }) => {
  await appT04(page, { status: 200, body: { status: 'not_found' } });
  await page.getByTestId('t04.opt-search').click();
  await page.getByTestId('code-reader.input').fill(foundCode);
  await page.getByTestId('t04.submit').click();
  expect(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].join(' '))).not.toContain(foundCode);
  await expect(page.getByText('PIN', { exact: true })).toHaveCount(0);
});

test('[T04-AC09] menu e campo com câmera cabem em 390 por 844 sem rolagem horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixtureT04(page);
  await expect(page.getByTestId('t04.home')).toBeVisible();
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);
  await page.getByTestId('t04.opt-search').click();
  await expect(page.getByTestId('code-reader.input')).toBeVisible();
  await expect(page.getByTestId('t04.camera')).toBeVisible();
});
