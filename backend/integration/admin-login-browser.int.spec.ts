import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { api, createUser, login, sql } from './fixture';
import { createAdministrator } from './admin-login-users';

const run = promisify(execFile);
const frontend = resolve(__dirname, '../../frontend');
const backend = resolve(__dirname, '..');
const assets = join(frontend, 'dist/jeito-gostoso/browser');
const employees = '/admin/funcionarios?status=ativos#lista';
const passwordRequest = '**/auth/v1/token?grant_type=password';

let browser: any;
let check: any;
let web: Server;
let unavailableApp: Awaited<ReturnType<typeof import('@nestjs/core').NestFactory.create>>;
let origin: string;
let unavailableOrigin: string;

function fixtureSetting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing disposable integration setting ${name}`);
  return value;
}

function configureMeta(html: string, name: string, value: string) {
  // Accept any placeholder the frontend ships (empty, blank or absent value); only the meta tag must exist.
  const marker = new RegExp(`name="jg-${name}" content(?:="[^"]*")?(?=>)`);
  if (!marker.test(html)) throw new Error(`Missing frontend metadata jg-${name}`);
  const escaped = value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  return html.replace(marker, () => `name="jg-${name}" content="${escaped}"`);
}

beforeAll(async () => {
  const playwrightPath = join(frontend, 'node_modules/@playwright/test');
  if (!existsSync(join(playwrightPath, 'package.json')) ||
      !existsSync(join(frontend, 'node_modules/.bin/ng'))) {
    await run('npm', ['install', '--include=dev', '--no-package-lock', '--no-audit', '--no-fund'], {
      cwd: frontend, timeout: 180_000,
    });
  }
  await Promise.all([
    run('npm', ['run', 'build'], { cwd: frontend, timeout: 120_000 }),
    run('npm', ['run', 'build'], { cwd: backend, timeout: 120_000 }),
  ]);

  const { chromium, expect: browserExpect } = require(playwrightPath);
  check = browserExpect;
  // GitHub-hosted Linux runners supply Chrome. A local runner can point to Chromium.
  browser = await chromium.launch(process.env.A01_CHROMIUM_PATH
    ? { executablePath: process.env.A01_CHROMIUM_PATH }
    : { channel: 'chrome' });

  const { NestFactory } = require('@nestjs/core');
  const { AppModule } = require(join(backend, 'dist/app.module.js'));
  unavailableApp = await NestFactory.create(AppModule, { logger: false });
  await unavailableApp.listen(0, '127.0.0.1');
  unavailableOrigin = await unavailableApp.getUrl();

  const html = await readFile(join(assets, 'index.html'), 'utf8');
  const index = configureMeta(
    configureMeta(html, 'supabase-url', fixtureSetting('IT_SUPABASE_URL')),
    'supabase-public-key', fixtureSetting('IT_ANON_KEY'),
  );
  const normalIndex = configureMeta(index, 'api-base', '/api');
  const unavailableIndex = configureMeta(index, 'api-base', '/unavailable-api');
  const types: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
  web = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? '/', origin);
      if (url.pathname === '/unavailable-api/admin/me') {
        const upstream = await fetch(unavailableOrigin + '/admin/me', {
          headers: { authorization: request.headers.authorization ?? '' },
        });
        const body = await upstream.text();
        response.writeHead(upstream.status, { 'Content-Type': 'application/json' }).end(body);
      } else if (url.pathname.startsWith('/api/')) {
        const token = request.headers.authorization?.replace(/^Bearer /i, '');
        const upstream = await api(request.method ?? 'GET', url.pathname.slice(4) + url.search, token);
        response.writeHead(upstream.status, { 'Content-Type': 'application/json' }).end(upstream.text);
      } else if (extname(url.pathname)) {
        const data = await readFile(join(assets, url.pathname));
        response.writeHead(200, { 'Content-Type': types[extname(url.pathname)] ?? 'application/octet-stream' }).end(data);
      } else {
        response.writeHead(200, { 'Content-Type': 'text/html' })
          .end(url.searchParams.has('unavailable') ? unavailableIndex : normalIndex);
      }
    } catch {
      response.writeHead(500).end();
    }
  });
  web.listen(0, '127.0.0.1');
  await once(web, 'listening');
  origin = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
}, 330_000);

afterAll(async () => {
  await browser?.close();
  if (web) await new Promise<void>((done, reject) => web.close(error => error ? reject(error) : done()));
  await unavailableApp?.close();
});

function browserTest(title: string, exercise: (page: any, context: any) => Promise<void>) {
  test(title, async () => {
    const context = await browser.newContext();
    try {
      await exercise(await context.newPage(), context);
    } finally {
      await context.close();
    }
  }, 45_000);
}

async function fillLogin(page: any, email: string, password = fixtureSetting('IT_PASSWORD')) {
  await page.getByTestId('auth.email').fill(email);
  await page.getByTestId('auth.password').fill(password);
}

async function requestRecovery(page: any, email: string) {
  await page.goto(origin + '/login/recuperar');
  await page.getByTestId('auth.forgot-email').fill(email);
  const [response] = await Promise.all([
    page.waitForResponse((candidate: any) => new URL(candidate.url()).pathname === '/auth/v1/recover'),
    page.getByTestId('auth.forgot-submit').click(),
  ]);
  expect(response.status()).toBe(200);
  await check(page.getByTestId('auth.forgot-sent')).toBeVisible();
}

async function recoveryLink(page: any, user: { id: string; email: string }) {
  await requestRecovery(page, user.email);
  const [row] = await sql<{ recovery_token: string }>(
    'select recovery_token from auth.users where id = $1', [user.id],
  );
  if (!row?.recovery_token) throw new Error('Auth did not issue a recovery token for the test user');
  return origin + '/login/nova-senha?' + new URLSearchParams({ type: 'recovery', token_hash: row.recovery_token });
}

browserTest('[A01-AC01] empty submit marks both fields invalid and sends no Supabase request', async page => {
  const requests: string[] = [];
  page.on('request', (request: any) => {
    if (new URL(request.url()).pathname.startsWith('/auth/v1/')) requests.push(request.url());
  });
  await page.goto(origin + '/login');
  await page.getByTestId('auth.submit').click();
  await check(page.getByText('Informe seu e-mail.', { exact: true })).toBeVisible();
  await check(page.getByText('Informe sua senha.', { exact: true })).toBeVisible();
  await check(page.getByTestId('auth.email')).toHaveAttribute('aria-invalid', 'true');
  await check(page.getByTestId('auth.password')).toHaveAttribute('aria-invalid', 'true');
  await check(page.getByTestId('auth.email')).toBeFocused();
  expect(requests).toEqual([]);
});

browserTest('[A01-AC02] real credential rejection clears and refocuses only the password', async page => {
  const { email } = await createUser();
  await page.goto(origin + '/login');
  await fillLogin(page, email, randomUUID());
  const [response] = await Promise.all([
    page.waitForResponse(passwordRequest),
    page.getByTestId('auth.submit').click(),
  ]);
  expect(response.status()).toBe(400);
  await check(page.getByTestId('auth.alert')).toHaveAttribute('data-kind', 'invalid');
  await check(page.getByTestId('auth.email')).toHaveValue(email);
  await check(page.getByTestId('auth.password')).toHaveValue('');
  await check(page.getByTestId('auth.password')).toBeFocused();
});

browserTest('[A01-AC03] the password toggle reveals and hides the same value', async page => {
  await page.goto(origin + '/login');
  const field = page.getByTestId('auth.password');
  const toggle = page.getByTestId('auth.password-toggle');
  await field.fill(fixtureSetting('IT_PASSWORD'));
  await check(field).toHaveAttribute('type', 'password');
  await check(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await check(field).toHaveAttribute('type', 'text');
  await check(toggle).toHaveAttribute('aria-pressed', 'true');
  await check(toggle).toBeFocused();
  await toggle.click();
  await check(field).toHaveAttribute('type', 'password');
  await check(toggle).toHaveAttribute('aria-pressed', 'false');
  await check(field).toHaveValue(fixtureSetting('IT_PASSWORD'));
});

browserTest('[A01-AC04] fields stay disabled while real Auth is pending and unlock on rejection', async page => {
  const { email } = await createUser();
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route(passwordRequest, async (route: any) => {
    await pending;
    await route.continue();
  });
  await page.goto(origin + '/login');
  await fillLogin(page, email, randomUUID());
  const submit = page.getByTestId('auth.submit');
  const exchange = Promise.all([page.waitForRequest(passwordRequest), submit.click()]);
  try {
    await exchange;
    await check(submit).toBeDisabled();
    await check(submit).toHaveAttribute('aria-busy', 'true');
    await check(page.getByTestId('auth.email')).toBeDisabled();
    await check(page.getByTestId('auth.password')).toBeDisabled();
    const rejected = page.waitForResponse(passwordRequest);
    release();
    expect((await rejected).status()).toBe(400);
  } finally {
    release();
  }
  await check(submit).toBeEnabled();
  await check(submit).toHaveAttribute('aria-busy', 'false');
  await check(page.getByTestId('auth.email')).toBeEnabled();
  await check(page.getByTestId('auth.password')).toBeEnabled();
});

browserTest('[A01-AC05] authorized sign-in activates Painel', async page => {
  const { email } = await createAdministrator();
  await page.goto(origin + '/login');
  await fillLogin(page, email);
  const profile = page.waitForResponse('**/admin/me');
  await page.getByTestId('auth.submit').click();
  expect((await profile).status()).toBe(200);
  await check(page).toHaveURL(origin + '/admin');
  await check(page.locator('[data-testid="nav.painel"][aria-current="page"]').first()).toBeAttached();
});

browserTest('[A01-AC06] a signed-in non-admin sees access denied', async page => {
  const { email } = await createUser();
  await page.goto(origin + '/login');
  await fillLogin(page, email);
  const profile = page.waitForResponse('**/admin/me');
  await page.getByTestId('auth.submit').click();
  expect((await profile).status()).toBe(403);
  await check(page.getByTestId('state.access-denied')).toContainText(email);
  await check(page).toHaveURL(origin + '/login');
  await check(page.getByTestId('nav.painel')).toHaveCount(0);
});

browserTest('[A01-AC07] a real Nest 503 leaves the user on login with an unavailable alert', async page => {
  const { email } = await createAdministrator();
  const loginUrl = origin + '/login?unavailable=1';
  await page.goto(loginUrl);
  await fillLogin(page, email);
  // Only the in-process Nest instance loses its public Auth URL. The CI API
  // and the browser's real Supabase connection remain configured.
  const url = process.env.SUPABASE_URL;
  try {
    delete process.env.SUPABASE_URL;
    const [profile, signIn] = await Promise.all([
      page.waitForResponse(origin + '/unavailable-api/admin/me', { timeout: 10_000 }),
      page.waitForResponse(passwordRequest, { timeout: 10_000 }),
      page.getByTestId('auth.submit').click(),
    ]);
    expect(signIn.status()).toBe(200);
    expect(profile.status()).toBe(503);
    expect(await profile.json()).toMatchObject({ message: 'Authentication is not configured' });
  } finally {
    if (url !== undefined) process.env.SUPABASE_URL = url;
  }
  await check(page.getByTestId('auth.alert')).toHaveAttribute('data-kind', 'unavailable');
  await check(page).toHaveURL(loginUrl);
  await check(page.getByTestId('nav.painel')).toHaveCount(0);
});

browserTest('[A01-AC08] offline submit preserves both values and shows a network alert', async (page, context) => {
  const { email } = await createUser();
  const password = fixtureSetting('IT_PASSWORD');
  await page.goto(origin + '/login');
  await fillLogin(page, email, password);
  await context.setOffline(true);
  try {
    await page.getByTestId('auth.submit').click();
    await check(page.getByTestId('auth.alert')).toHaveAttribute('data-kind', 'network');
    await check(page.getByTestId('auth.email')).toHaveValue(email);
    await check(page.getByTestId('auth.password')).toHaveValue(password);
    await check(page.getByTestId('nav.painel')).toHaveCount(0);
  } finally {
    await context.setOffline(false);
  }
});

browserTest('[A01-AC09] the protected deep link keeps its path, query and fragment after login', async page => {
  const { email } = await createAdministrator();
  await page.goto(origin + employees);
  await check(page.getByTestId('auth.submit')).toBeVisible();
  expect(new URL(page.url()).searchParams.get('next')).toBe(employees);
  await fillLogin(page, email);
  await page.getByTestId('auth.submit').click();
  await check(page).toHaveURL(origin + employees);
  await check(page.locator('[data-testid="nav.funcionarios"][aria-current="page"]').first()).toBeAttached();
});

browserTest('[A01-AC10] a real 401 opens re-login and returns to the previous page', async page => {
  const { email } = await createAdministrator();
  await page.goto(origin + employees);
  await fillLogin(page, email);
  await page.getByTestId('auth.submit').click();
  await check(page).toHaveURL(origin + employees);

  // Forward an invalid bearer for one profile check so the real API returns 401.
  await page.route('**/admin/me', async (route: any) => {
    await route.continue({ headers: { ...route.request().headers(), authorization: 'Bearer expired-test-token' } });
  }, { times: 1 });
  const unauthorized = page.waitForResponse('**/admin/me');
  await page.locator('[data-testid="nav.terminais"]:visible').click();
  expect((await unauthorized).status()).toBe(401);
  const dialog = page.getByRole('dialog', { name: 'Sua sessão expirou' });
  await check(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Entrar novamente' }).click();

  await check(page.getByTestId('auth.alert')).toHaveAttribute('data-kind', 'expired');
  await check(page.getByTestId('auth.email')).toHaveValue(email);
  expect(new URL(page.url()).searchParams.get('next')).toBe(employees);
  await page.getByTestId('auth.password').fill(fixtureSetting('IT_PASSWORD'));
  await page.getByTestId('auth.submit').click();
  await check(page).toHaveURL(origin + employees);
});

browserTest('[A01-AC11] real recovery gives the same confirmation for a known and unknown address', async page => {
  const { email } = await createUser();
  const unknown = `unknown-${randomUUID()}@example.test`;
  const confirmations: string[] = [];
  for (const address of [email, unknown]) {
    await requestRecovery(page, address);
    const confirmation = page.getByTestId('auth.forgot-sent');
    await check(confirmation).toContainText(address);
    confirmations.push((await confirmation.innerText()).replace(address, '<email>'));
  }
  expect(confirmations[0]).toBe(confirmations[1]);
});

browserTest('[A01-AC12] both invalid new-password inputs stop before an Auth update', async page => {
  const user = await createUser();
  const link = await recoveryLink(page, user);
  let updates = 0;
  page.on('request', (request: any) => {
    if (new URL(request.url()).pathname === '/auth/v1/user' && request.method() === 'PUT') updates++;
  });
  await page.goto(link);
  const submit = page.getByTestId('auth.reset-submit');
  const password = page.getByTestId('auth.new-password');
  const confirmation = page.getByTestId('auth.confirm-password');
  await password.fill('1234567');
  await confirmation.fill('1234567');
  await submit.click();
  await check(password).toHaveAttribute('aria-invalid', 'true');
  await check(page.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeVisible();

  await password.fill('Valid-new-password-42');
  await submit.click();
  await check(confirmation).toHaveAttribute('aria-invalid', 'true');
  await check(page.getByText('As senhas não conferem. Digite a mesma senha nos dois campos.')).toBeVisible();
  expect(updates).toBe(0);
  expect(await login(user.email)).toBeTruthy();
});

browserTest('[A01-AC13] real Auth rejects an invalid recovery token and the retry link opens recovery', async page => {
  const verification = page.waitForResponse('**/auth/v1/verify');
  await page.goto(origin + '/login/nova-senha?type=recovery&token_hash=' + randomUUID());
  expect((await verification).status()).toBe(403);
  await check(page.getByTestId('auth.reset-invalid')).toBeVisible();
  await page.getByTestId('auth.request-new-link').click();
  await check(page).toHaveURL(origin + '/login/recuperar');
  await check(page.getByTestId('auth.forgot-email')).toBeVisible();
});

browserTest('[A01-AC14] a real password update ends recovery and requires the new password', async page => {
  const user = await createUser();
  const link = await recoveryLink(page, user);
  const newPassword = `New-${randomUUID()}`;
  await page.goto(link);
  await page.getByTestId('auth.new-password').fill(newPassword);
  await page.getByTestId('auth.confirm-password').fill(newPassword);
  const logout = page.waitForResponse('**/auth/v1/logout?scope=local');
  await page.getByTestId('auth.reset-submit').click();
  expect((await logout).status()).toBe(204);
  await page.getByTestId('auth.go-to-login').click();
  await check(page.getByTestId('auth.alert')).toHaveAttribute('data-kind', 'resetDone');

  await page.goto(origin + employees);
  await check(page.getByTestId('auth.submit')).toBeVisible();
  await check(page.getByTestId('nav.painel')).toHaveCount(0);
  await expect(login(user.email)).rejects.toThrow(/HTTP 400$/);
  expect(await login(user.email, newPassword)).toBeTruthy();

  await page.goto(link);
  await check(page.getByTestId('auth.reset-invalid')).toBeVisible();
});

browserTest('[A01-AC15] the brand is hidden on mobile and to the left of the form on desktop', async page => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + '/login');
  const brand = page.locator('.auth-brand');
  const form = page.locator('.auth-form');
  await check(brand).toBeHidden();
  await check(form).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await check(brand).toBeVisible();
  const brandBox = await brand.boundingBox();
  const formBox = await form.boundingBox();
  expect(formBox.x).toBeGreaterThanOrEqual(brandBox.x + brandBox.width);
});
