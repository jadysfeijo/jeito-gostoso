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

test('[T01-AC04] QR lido normaliza como a digitação e ambos passam por ativando', async ({ page }) => {
  await isolateBackend(page);
  const requests = [];
  const routes = [];
  await page.route('http://api.test/terminal/activate', route => {
    requests.push(route.request().postDataJSON());
    routes.push(route);
  });
  await page.addInitScript(value => {
    navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [{ stop() {} }] });
    HTMLMediaElement.prototype.play = async () => {};
    globalThis.BarcodeDetector = class { async detect() { return [{ rawValue: value }]; } };
  }, '4D11-02BE '.repeat(8));
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill('4D11 02BE'.repeat(8));
  await page.getByTestId('t01.activate').click();
  await expect.poll(() => routes.length).toBe(1);
  await expect(page.getByTestId('t01.activating')).toBeVisible();
  await routes[0].fulfill({ status: 200, json: { name: 'Câmara fria' } });
  await expect(page.getByTestId('t01.done')).toBeVisible();

  await page.evaluate(() => localStorage.clear());
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.scan').click();
  await expect.poll(() => routes.length).toBe(2);
  await expect(page.getByTestId('t01.activating')).toBeVisible();
  expect(requests[0].code).toBe(code);
  expect(requests[1].code).toBe(requests[0].code);
  await routes[1].fulfill({ status: 200, json: { name: 'Câmara fria' } });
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

for (const [label, response, kind] of [
  ['não reconhecido', { status: 401, json: {} }, 'invalid'],
  ['expirado', { status: 410, json: {} }, 'expired'],
  ['proibido', { status: 403, json: {} }, 'unavailable'],
  ['serviço indisponível', { status: 503, json: {} }, 'unavailable'],
  ['falha de rede', undefined, 'network'],
]) {
  test(`[T01-AC08] erro ${label} do QR tem data-kind e não reenvia sozinho`, async ({ page }) => {
    await page.addInitScript(c => {
    navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [] });
    HTMLMediaElement.prototype.play = async () => {};
    globalThis.BarcodeDetector = class { async detect() { return [{ rawValue: c }]; } };
    }, code);
    await isolateBackend(page);
    let calls = 0;
    await page.route('http://api.test/terminal/activate', route => {
      calls++;
      return response ? route.fulfill(response) : route.abort();
    });
    await page.goto(APP + '/terminal');
    await page.getByTestId('t01.scan').click();
    await expect(page.getByTestId('t01.error')).toHaveAttribute('data-kind', kind);
    await page.waitForTimeout(300);
    expect(calls).toBe(1);
  });
}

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

test('[T01-AC10] sucesso permanece em ativando, mostra nome e segue para T04', async ({ page }) => {
  await isolateBackend(page);
  let activationRoute;
  const pendingActivation = new Promise(resolve => { activationRoute = resolve; });
  await page.route('http://api.test/terminal/activate', route => activationRoute(route));
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(code);
  await page.getByTestId('t01.activate').click();
  const route = await pendingActivation;
  await expect(page.getByTestId('t01.activating')).toBeVisible();
  await expect(page.getByTestId('t01.continue')).toHaveCount(0);
  await route.fulfill({ status: 200, json: { name: 'Câmara fria' } });
  await expect(page.getByTestId('t01.done-name')).toHaveText('Câmara fria');
  await expect(page.getByTestId('term.name')).toHaveText('Câmara fria');
  await page.getByTestId('t01.continue').click();
  await expect(page.getByTestId('t04.home')).toBeVisible();
});

test('[T01-AC11] ativa e só então recarrega diretamente na T04', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/terminal/activate', 200, { name: 'Câmara fria' });
  await mockApi(page, '/terminal/me', 200, { name: 'Câmara fria' });
  await page.goto(APP + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(code);
  await page.getByTestId('t01.activate').click();
  await expect(page.getByTestId('t01.done')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('t04.home')).toBeVisible();
  await expect(page.getByTestId('t01.start')).toHaveCount(0);
});

test('[T01-AC12] sessão revogada volta ao início', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 401, { error: 'revoked' });
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal');
  await expect(page.getByTestId('t01.start')).toBeVisible();
});

test('[T01-AC13] não persiste PIN, código ou funcionário em nenhum armazenamento', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/terminal/activate', 200, { name: 'Câmara fria' });
  await page.goto(APP + '/terminal');
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('unrelated-ui-state', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('safe');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const transaction = request.result.transaction('safe', 'readwrite');
      transaction.onerror = () => reject(transaction.error);
      transaction.oncomplete = () => resolve();
      transaction.objectStore('safe').put({ theme: 'dark' }, 'preferences');
    };
  }));
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(code);
  await page.getByTestId('t01.activate').click();
  await expect(page.getByTestId('t01.done')).toBeVisible();
  const stored = await page.evaluate(async () => {
    const databases = indexedDB.databases ? await indexedDB.databases() : [];
    const indexed = await Promise.all(databases.map(async database => new Promise(resolve => {
      if (!database.name) return resolve([]);
      const request = indexedDB.open(database.name);
      request.onerror = () => resolve([]);
      request.onsuccess = () => {
        const names = Array.from(request.result.objectStoreNames);
        if (!names.length) return resolve([]);
        const transaction = request.result.transaction(names, 'readonly');
        const rows = [];
        let remaining = names.length;
        for (const name of names) {
          const all = transaction.objectStore(name).getAll();
          all.onsuccess = () => { rows.push(...all.result); if (!--remaining) resolve(rows); };
          all.onerror = () => { if (!--remaining) resolve(rows); };
        }
      };
    })));
    return {
      local: Object.entries(localStorage),
      session: Object.entries(sessionStorage),
      indexed,
      url: location.href,
    };
  });
  expect(JSON.stringify(stored.indexed)).toContain('dark');
  for (const sensitive of [code, '9876', 'Funcionária de teste']) {
    expect(JSON.stringify(stored.local)).not.toContain(sensitive);
    expect(JSON.stringify(stored.session)).not.toContain(sensitive);
    expect(JSON.stringify(stored.indexed)).not.toContain(sensitive);
    expect(stored.url).not.toContain(sensitive);
  }
});

test('[T01-AC14] ações têm 64px no celular e não há rolagem horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(FIXTURE + '/terminal');
  const result = await page.locator('.tbtn, .back').evaluateAll(elements => ({ heights: elements.map(el => el.getBoundingClientRect().height), overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth }));
  expect(result.heights.every(height => height >= 64)).toBe(true);
  expect(result.overflow).toBe(false);
});
