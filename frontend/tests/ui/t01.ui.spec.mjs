import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const code = '4d1102be'.repeat(8);

test('[T01-AC01] inicia desativado com a barra sem nome', async ({ page }) => {
  await page.goto(FIXTURE + '/terminal');
  await expect(page.getByTestId('t01.start')).toBeVisible();
  await expect(page.getByTestId('term.name')).toHaveCount(0);
  await expect(page.getByTestId('term.topbar')).toContainText('Terminal não ativado');
});

test('[T01-AC02] só pede a câmera depois do toque e aguarda permissão', async ({ page }) => {
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => new Promise(() => {}); });
  await page.goto(FIXTURE + '/terminal');
  await expect(page.getByTestId('t01.camera')).toHaveCount(0);
  await page.getByTestId('t01.scan').click();
  await expect(page.getByTestId('t01.camera')).toHaveAttribute('data-state', 'requesting');
});

test('[T01-AC03] mostra as duas saídas de câmera', async ({ page }) => {
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError')); });
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.scan').click();
  await expect(page.getByTestId('t01.camera-denied')).toBeVisible();
  await expect(page.getByTestId('t01.type-code')).toBeVisible();
});

test('[T01-AC03] sem câmera oferece digitação', async ({ page }) => {
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotFoundError')); });
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.scan').click();
  await expect(page.getByTestId('t01.camera-unavailable')).toBeVisible();
  await expect(page.getByTestId('t01.type-code')).toBeVisible();
});

test('[T01-AC04] código do QR e código manual usam o mesmo payload', async ({ page }) => {
  await isolateBackend(page);
  const requests = [];
  await mockApi(page, '/terminal/activate', 200, { name: 'Câmara fria' });
  await page.on('request', request => { if (request.url().endsWith('/terminal/activate')) requests.push(request.postDataJSON()); });
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill('4D11 02BE'.repeat(8));
  await page.getByTestId('t01.activate').click();
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0].code).toBe(code);
});

test('[T01-AC05] normaliza espaços, maiúsculas e contador alfanumérico', async ({ page }) => {
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill('4D11 02BE');
  await expect(page.getByTestId('t01.code-count')).toHaveText('8 de 64');
  await page.getByTestId('t01.activate').click();
  await expect(page.getByTestId('t01.code')).toHaveValue('4d1102be');
});

test('[T01-AC06] rejeita vazio e tamanho inválido sem chamar backend', async ({ page }) => {
  await isolateBackend(page);
  let calls = 0;
  await page.route('http://api.test/terminal/activate', route => { calls++; return route.fulfill({ status: 200, json: {} }); });
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.activate').click();
  await expect(page.getByTestId('t01.code')).toHaveAttribute('aria-invalid', 'true');
  await page.getByTestId('t01.code').fill('abc');
  await page.getByTestId('t01.activate').click();
  await expect(page.getByTestId('t01.code')).toHaveAttribute('aria-invalid', 'true');
  expect(calls).toBe(0);
});

test('[T01-AC07] código digitado inválido mantém o campo preenchido', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/terminal/activate', 401, { error: 'invalid' });
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(code);
  await page.getByTestId('t01.activate').click();
  await expect(page.getByTestId('t01.alert')).toHaveAttribute('data-kind', 'invalid');
  await expect(page.getByTestId('t01.code')).toHaveValue(code);
});

test('[T01-AC08] erro do QR mostra erro próprio e não repete sozinho', async ({ page }) => {
  await page.addInitScript(c => {
    navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [] });
    HTMLMediaElement.prototype.play = async () => {};
    globalThis.BarcodeDetector = class { async detect() { return [{ rawValue: c }]; } };
  }, code);
  await isolateBackend(page);
  let calls = 0;
  await page.route('http://api.test/terminal/activate', route => { calls++; return route.fulfill({ status: 410, json: {} }); });
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.scan').click();
  await expect(page.getByTestId('t01.error')).toHaveAttribute('data-kind', 'expired');
  expect(calls).toBe(1);
});

test('[T01-AC09] erro de rede indica offline e tenta o mesmo código sob ação', async ({ page }) => {
  await isolateBackend(page);
  let calls = 0;
  await page.route('http://api.test/terminal/activate', route => { calls++; return route.abort(); });
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(code);
  await page.getByTestId('t01.activate').click();
  await expect(page.getByTestId('t01.error')).toHaveAttribute('data-kind', 'network');
  await expect(page.getByTestId('term.connection')).toHaveAttribute('data-online', 'false');
  await page.getByTestId('t01.retry').click();
  await expect.poll(() => calls).toBe(2);
});

test('[T01-AC10] sucesso mostra nome na tela e segue para T02', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/terminal/activate', 200, { name: 'Câmara fria' });
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(code);
  await page.getByTestId('t01.activate').click();
  await expect(page.getByTestId('t01.done-name')).toHaveText('Câmara fria');
  await expect(page.getByTestId('term.name')).toHaveText('Câmara fria');
  await page.getByTestId('t01.continue').click();
  await expect(page.getByTestId('t02')).toBeVisible();
});

test('[T01-AC11] terminal persistido reabre diretamente na T02', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, { name: 'Câmara fria' });
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal');
  await expect(page.getByTestId('t02')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('t02')).toBeVisible();
});

test('[T01-AC12] sessão revogada volta ao início', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 401, { error: 'revoked' });
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal');
  await expect(page.getByTestId('t01.start')).toBeVisible();
});

test('[T01-AC13] não persiste código nem dados sensíveis na ativação', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/terminal/activate', 200, { name: 'Câmara fria' });
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(code);
  await page.getByTestId('t01.activate').click();
  await expect(page.getByTestId('t01.done')).toBeVisible();
  const stored = await page.evaluate(async () => ({ local: Object.values(localStorage), session: Object.values(sessionStorage), url: location.href, indexed: indexedDB.databases ? await indexedDB.databases() : [] }));
  expect(JSON.stringify(stored)).not.toContain(code);
  expect(stored.url).not.toContain(code);
});

test('[T01-AC14] ações têm 64px no celular e não há rolagem horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(FIXTURE + '/terminal');
  const result = await page.locator('.tbtn, .back').evaluateAll(elements => ({ heights: elements.map(el => el.getBoundingClientRect().height), overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth }));
  expect(result.heights.every(height => height >= 64)).toBe(true);
  expect(result.overflow).toBe(false);
});
