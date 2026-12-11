import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const code = '4d1102be'.repeat(8);
const employees = [
  { id: '2', displayName: 'Carlos Menezes', active: true, roles: ['operator'], hasPin: true },
  { id: '6', displayName: 'Marta Lima', active: true, roles: ['operator'], hasPin: true },
];

async function fixtureT03(page, employee = 'Marta Lima') {
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(code);
  await page.getByTestId('t01.activate').click();
  await page.getByTestId('t01.continue').click();
  await expect(page.getByTestId('t04.home')).toBeVisible();
  await page.getByTestId('t04.reference-check').click();
  await page.getByTestId('t02.employee').filter({ hasText: employee }).click();
  await page.getByTestId('t02.continue').click();
  await expect(page.getByTestId('t03.screen')).toBeVisible();
}

async function appT03(page, confirmStatus = 200, confirmBody = { ok: true }) {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, { name: 'Câmara fria' });
  await mockApi(page, '/terminal/employees', 200, { items: employees });
  await mockApi(page, '/terminal/operations/confirm', confirmStatus, confirmBody);
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal');
  await expect(page.getByTestId('t04.home')).toBeVisible();
  await page.getByTestId('t04.reference-check').click();
  await page.getByTestId('t02.employee').filter({ hasText: 'Marta Lima' }).click();
  await page.getByTestId('t02.continue').click();
}

test('[T03-AC01] mostra a operação e o funcionário escolhido com seus ids', async ({ page }) => {
  await fixtureT03(page);
  await expect(page.getByTestId('t03.operation-name')).toHaveText('Conferência de acesso');
  await expect(page.getByTestId('t03.operation')).toHaveAttribute('data-operation-id', '7b1e2c90-4a6d-4f3b-9c1e-2d5a8f0b3c47');
  await expect(page.getByTestId('t03.employee')).toHaveAttribute('data-id', '6');
  await expect(page.getByTestId('t03.employee')).toContainText('Marta Lima');
});

test('[T03-AC02] só habilita confirmar com quatro dígitos e trava o quinto', async ({ page }) => {
  await fixtureT03(page);
  await expect(page.getByTestId('t03.confirm')).toBeDisabled();
  await page.getByTestId('t03.key').filter({ hasText: '1' }).click();
  await page.getByTestId('t03.key').filter({ hasText: '2' }).click();
  await page.getByTestId('t03.key').filter({ hasText: '3' }).click();
  await expect(page.getByTestId('t03.confirm')).toBeDisabled();
  await page.getByTestId('t03.key').filter({ hasText: '4' }).click();
  await expect(page.getByTestId('t03.confirm')).toBeEnabled();
  await expect(page.getByTestId('t03.key').first()).toBeDisabled();
  await page.keyboard.press('5');
  await expect(page.getByTestId('t03.pin-dots')).toHaveAttribute('data-filled', '4');
});

test('[T03-AC03] nunca coloca os dígitos do PIN no DOM', async ({ page }) => {
  await fixtureT03(page);
  await page.keyboard.type('1234');
  const dom = await page.locator('body').innerHTML();
  expect(dom).not.toContain('1234');
  expect(await page.locator('input,textarea').count()).toBe(0);
  await expect(page.getByTestId('t03.pin-dots')).toHaveAttribute('data-filled', '4');
});

test('[T03-AC04] apagar remove o último dígito e desabilita vazio', async ({ page }) => {
  await fixtureT03(page);
  await expect(page.getByTestId('t03.backspace')).toBeDisabled();
  await page.getByTestId('t03.key').filter({ hasText: '1' }).click();
  await expect(page.getByTestId('t03.backspace')).toBeEnabled();
  await page.getByTestId('t03.backspace').click();
  await expect(page.getByTestId('t03.pin-dots')).toHaveAttribute('data-filled', '0');
  await expect(page.getByTestId('t03.backspace')).toBeDisabled();
});

test('[T03-AC05] teclado físico, Backspace e Enter reproduzem o teclado visual', async ({ page }) => {
  await fixtureT03(page);
  await page.keyboard.type('12');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('234');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('t03.success')).toBeVisible();
});

test('[T03-AC06] confirma uma vez com operationId e employeeId vinculados', async ({ page }) => {
  await appT03(page);
  const requests = [];
  page.on('request', request => { if (request.url().endsWith('/terminal/operations/confirm')) requests.push(request); });
  const operationId = await page.getByTestId('t03.operation').getAttribute('data-operation-id');
  const employeeId = await page.getByTestId('t03.employee').getAttribute('data-id');
  await page.keyboard.type('1234');
  await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t03.success')).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0].method()).toBe('POST');
  expect(requests[0].postDataJSON()).toMatchObject({ operationId, employeeId });
});

test('[T03-AC07] denied limpa o PIN e não repete sem novo confirmar', async ({ page }) => {
  await appT03(page, 200, { ok: false, reason: 'denied' });
  let calls = 0;
  page.on('request', request => { if (request.url().endsWith('/terminal/operations/confirm')) calls++; });
  await page.keyboard.type('0000');
  await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t03.message')).toHaveAttribute('data-kind', 'denied');
  await expect(page.getByTestId('t03.pin-dots')).toHaveAttribute('data-filled', '0');
  await page.waitForTimeout(100);
  expect(calls).toBe(1);
});

test('[T03-AC08] unavailable e rede mostram mensagens sem tentativa automática', async ({ page }) => {
  await appT03(page, 503, { reason: 'unavailable' });
  let calls = 0;
  page.on('request', request => { if (request.url().endsWith('/terminal/operations/confirm')) calls++; });
  await page.keyboard.type('0000');
  await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t03.message')).toHaveAttribute('data-kind', 'unavailable');
  await expect(page.getByTestId('t03.pin-dots')).toHaveAttribute('data-filled', '0');
  expect(calls).toBe(1);

  await page.route('http://api.test/terminal/operations/confirm', route => route.abort());
  await page.getByTestId('t03.key').filter({ hasText: '1' }).click();
  await page.getByTestId('t03.key').filter({ hasText: '2' }).click();
  await page.getByTestId('t03.key').filter({ hasText: '3' }).click();
  await page.getByTestId('t03.key').filter({ hasText: '4' }).click();
  await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t03.message')).toHaveAttribute('data-kind', 'network');
  await expect(page.getByTestId('t03.pin-dots')).toHaveAttribute('data-filled', '0');
  expect(calls).toBe(2);
});

test('[T03-AC09] sucesso mostra concluir e volta à T02 sem seleção', async ({ page }) => {
  await fixtureT03(page);
  await page.keyboard.type('1234');
  await page.getByTestId('t03.confirm').click();
  await expect(page.getByTestId('t03.success')).toBeVisible();
  await page.getByTestId('t03.done').click();
  await expect(page.getByTestId('t02.continue')).toBeDisabled();
});

test('[T03-AC10] cancelar volta sem seleção e sem confirmar', async ({ page }) => {
  await appT03(page);
  let calls = 0;
  page.on('request', request => { if (request.url().endsWith('/terminal/operations/confirm')) calls++; });
  await page.keyboard.type('12');
  await page.getByTestId('t03.cancel').click();
  await expect(page.getByTestId('t02.continue')).toBeDisabled();
  expect(calls).toBe(0);
});

test('[T03-AC11] uma nova operação após concluir exige nova seleção e novo PIN', async ({ page }) => {
  await fixtureT03(page);
  await page.keyboard.type('1234');
  await page.getByTestId('t03.confirm').click();
  await page.getByTestId('t03.done').click();
  await page.getByTestId('t02.employee').filter({ hasText: 'Carlos Menezes' }).click();
  await page.getByTestId('t02.continue').click();
  await expect(page.getByTestId('t03.pin-dots')).toHaveAttribute('data-filled', '0');
  await expect(page.getByTestId('t03.confirm')).toBeDisabled();
});

test('[T03-AC12] PIN não aparece em nenhum armazenamento, cookie ou URL', async ({ page }) => {
  await fixtureT03(page);
  await page.keyboard.type('1234');
  const state = await page.evaluate(async () => ({
    url: location.href, local: JSON.stringify(localStorage), session: JSON.stringify(sessionStorage), cookies: document.cookie,
    indexed: await indexedDB.databases(),
  }));
  expect(JSON.stringify(state)).not.toContain('1234');
});

test('[T03-AC13] não exibe contador de tentativas nem bloqueio', async ({ page }) => {
  await fixtureT03(page);
  await expect(page.getByText(/tentativa|bloquead/i)).toHaveCount(0);
});

test('[T03-AC14] em 390x844 teclado e ações cabem sem rolagem e teclas têm 64px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixtureT03(page);
  const metrics = await page.evaluate(() => ({
    scroll: document.documentElement.scrollHeight,
    viewport: innerHeight,
    key: document.querySelector('[data-testid="t03.key"]').getBoundingClientRect().width,
    cancel: document.querySelector('[data-testid="t03.cancel"]').getBoundingClientRect().bottom,
    confirm: document.querySelector('[data-testid="t03.confirm"]').getBoundingClientRect().bottom,
  }));
  expect(metrics.scroll).toBeLessThanOrEqual(metrics.viewport);
  expect(metrics.key).toBe(64);
  expect(metrics.cancel).toBeLessThanOrEqual(844);
  expect(metrics.confirm).toBeLessThanOrEqual(844);
});
