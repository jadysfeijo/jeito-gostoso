import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const activationCode = '4d1102be'.repeat(8);

test('[ANG-SCANNER-AC01] câmera solicita permissão somente após ação e suporta os formatos de código aprovados', async ({ page }) => {
  let formats;
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [{ stop() {} }] });
    HTMLMediaElement.prototype.play = async () => {};
    globalThis.BarcodeDetector = class {
      constructor(options) { globalThis.__scannerFormats = options.formats; }
      async detect() { return []; }
    };
  });
  await page.goto(FIXTURE + '/terminal');
  await expect(page.getByTestId('t01.camera')).toHaveCount(0);
  await page.getByTestId('t01.scan').click();
  await expect(page.getByTestId('t01.camera')).toHaveAttribute('data-state', 'scanning');
  formats = await page.evaluate(() => globalThis.__scannerFormats);
  expect(formats).toEqual(expect.arrayContaining(['qr_code', 'ean_8', 'ean_13', 'upc_a', 'itf', 'code_128']));
});

for (const [label, value] of [
  ['EAN-8', '96385074'],
  ['EAN-13', '7891000315507'],
  ['UPC-A', '012345678905'],
  ['GTIN-14 via ITF', '00012345678905'],
  ['GTIN-14 via Code 128', '00012345678905'],
  ['QR', activationCode],
]) {
  test(`[ANG-SCANNER-AC01] câmera emite ${label} sem interpretar o código`, async ({ page }) => {
    await isolateBackend(page);
    await mockApi(page, '/terminal/activate', 200, { name: 'Terminal de teste' });
    await page.addInitScript(valueToRead => {
      navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [{ stop() {} }] });
      HTMLMediaElement.prototype.play = async () => {};
      globalThis.BarcodeDetector = class { async detect() { return [{ rawValue: valueToRead }]; } };
    }, value);
    await page.goto(APP + '/terminal');
    await page.getByTestId('t01.scan').click();
    await expect(page.getByTestId('t01.activating')).toBeVisible();
    await expect(page.getByTestId('t01.done-name')).toHaveText('Terminal de teste');
  });
}

test('[ANG-SCANNER-AC02] leitor USB e digitação manual usam o mesmo campo e Enter emite o código', async ({ page }) => {
  await isolateBackend(page);
  let request;
  await page.route('http://api.test/terminal/activate', route => {
    request = route.request().postDataJSON();
    return route.fulfill({ status: 200, json: { name: 'Terminal USB' } });
  });
  await page.goto(APP + '/terminal');
  const field = page.getByTestId('t01.code');
  await page.getByTestId('t01.type-code').click();
  await field.fill('4D11-02BE '.repeat(8));
  await field.press('Enter');
  await expect(page.getByTestId('t01.done')).toBeVisible();
  expect(request).toEqual({ code: activationCode });
});

test('[ANG-SCANNER-AC03] câmera negada e câmera indisponível oferecem entrada alternativa', async ({ page }) => {
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError')); });
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.scan').click();
  await expect(page.getByTestId('t01.camera-denied')).toBeVisible();
  await page.getByTestId('t01.type-code').click();
  await expect(page.getByTestId('t01.manual')).toBeVisible();

  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotFoundError')); });
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.scan').click();
  await expect(page.getByTestId('t01.camera-unavailable')).toBeVisible();
});

test('[ANG-SCANNER-AC04] o componente não aplica regra de negócio antes de emitir', async ({ page }) => {
  await isolateBackend(page);
  let calls = 0;
  await page.route('http://api.test/terminal/activate', route => { calls++; return route.fulfill({ status: 401, json: {} }); });
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill('00012345678905');
  await page.getByTestId('t01.code').press('Enter');
  await expect(page.getByTestId('t01.alert')).toHaveAttribute('data-kind', 'invalid');
  expect(calls).toBe(1);
});
