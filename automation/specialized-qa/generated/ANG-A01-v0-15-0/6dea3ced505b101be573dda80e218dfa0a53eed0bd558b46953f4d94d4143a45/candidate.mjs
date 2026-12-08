import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const check = { criterion_id: 'A01-AC10', index: 0, passed: false };
const loopback = new Set(['127.0.0.1', '[::1]']);
const timeout = 15000;

function required(name) {
  const value = process.env[name];
  assert.ok(value, `Missing fixture setting ${name}`);
  return value;
}

function httpFixture(name) {
  const url = new URL(required(name));
  assert.ok(loopback.has(url.hostname) && ['http:', 'https:'].includes(url.protocol));
  assert.ok(!url.username && !url.password && !url.search && !url.hash);
  return url.href.replace(/\/$/, '');
}

function databaseFixture() {
  const url = new URL(required('QA_DB_URL'));
  assert.ok(loopback.has(url.hostname) && ['postgres:', 'postgresql:'].includes(url.protocol));
  assert.ok(!url.search && !url.hash, 'Use a direct loopback database URL');
  return url.href;
}

async function run() {
  const frontend = httpFixture('QA_FRONTEND_URL');
  const api = httpFixture('QA_API_URL');
  const supabase = httpFixture('QA_SUPABASE_URL');
  const email = required('QA_ADMIN_EMAIL');
  const password = required('QA_PASSWORD');
  const anonKey = required('QA_ANON_KEY');
  const database = databaseFixture();
  const { chromium } = await import('playwright');
  const { default: pg } = await import('pg');
  const db = new pg.Client({ connectionString: database, connectionTimeoutMillis: 5000, statement_timeout: 5000, query_timeout: 7000 });
  const employeeId = randomUUID();
  const employeeName = `AAA QA ${employeeId}`;
  const origins = new Set([frontend, api, supabase].map(value => new URL(value).origin));
  const employeePath = '/admin/funcionarios';
  const employeeUrl = `${frontend}${employeePath}`;
  const adminMe = `${api}/admin/me`;
  const employees = `${api}/admin/employees`;
  const tokenEndpoint = `${supabase}/auth/v1/token`;
  let browser;
  let connected = false;

  try {
    await db.connect();
    connected = true;
    await db.query('insert into public.employees (id, display_name, active) values ($1, $2, true)', [employeeId, employeeName]);
    browser = await chromium.launch({ headless: true, timeout });
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    await context.routeWebSocket('**/*', socket => socket.close());
    await context.route('**/*', async route => {
      if (!origins.has(new URL(route.request().url()).origin)) {
        await route.abort();
        return;
      }
      try {
        const response = await route.fetch({ maxRedirects: 0, timeout });
        if (response.status() >= 300 && response.status() < 400 && response.headers().location) {
          await route.abort();
        } else {
          await route.fulfill({ response });
        }
      } catch {
        await route.abort().catch(() => {});
      }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    page.setDefaultNavigationTimeout(timeout);
    await page.clock.install();
    const field = id => page.getByTestId(id);
    const loginScreen = field('auth.screen').and(page.locator('[data-view="login"]'));
    const dialog = page.getByRole('dialog', { name: 'Sua sessão expirou', exact: true });
    const getResponse = (url, operation) => Promise.all([
      page.waitForResponse(response => response.url() === url && response.request().method() === 'GET'),
      operation(),
    ]).then(([response]) => response);
    const isGrant = (response, grant) => {
      const url = new URL(response.url());
      return `${url.origin}${url.pathname}` === tokenEndpoint &&
        url.searchParams.get('grant_type') === grant && response.request().method() === 'POST';
    };
    async function submit() {
      await field('auth.password').fill(password);
      const response = await getResponse(adminMe, () => field('auth.submit').click());
      assert.equal(response.status(), 200, 'Fixture account must be recognized by jg_is_admin');
      return response;
    }
    async function verifyList(response) {
      assert.equal(response.status(), 200);
      const { items } = await response.json();
      assert.ok(Array.isArray(items) && items.some(item => item.id === employeeId && item.displayName === employeeName));
      const row = field('emp-list.table').getByTestId('emp-list.row').and(page.locator(`[data-id="${employeeId}"]`));
      const search = field('emp-list.search');
      await search.waitFor({ state: 'visible' });
      if (!(await row.isVisible())) await search.fill(employeeName);
      await row.getByText(employeeName, { exact: true }).waitFor({ state: 'visible' });
    }
    async function expired() {
      // A normal-route Angular development build exposes this read-only probe.
      // The supplied snapshot omits the shell template, so use EmployeeList's known AdminAuth reference.
      return page.locator('jg-employee-list').evaluate(host => {
        const component = globalThis.ng?.getComponent?.(host);
        if (typeof component?.auth?.expired !== 'function') throw new Error('Angular AdminAuth probe unavailable');
        return component.auth.expired();
      });
    }

    await page.goto(`${frontend}/login`);
    await loginScreen.waitFor({ state: 'visible' });
    await field('auth.email').fill(email);
    const [passwordGrant, initialMe] = await Promise.all([
      page.waitForResponse(response => isGrant(response, 'password')),
      submit(),
    ]);
    assert.equal(passwordGrant.status(), 200);
    const session = await passwordGrant.json();
    assert.ok(typeof session.access_token === 'string' && typeof session.refresh_token === 'string');
    assert.equal((await initialMe.request().headerValue('authorization')) === `Bearer ${session.access_token}`, true);
    await page.waitForURL(`${frontend}/admin`);
    await verifyList(await getResponse(employees, () => field('nav.funcionarios').click()));
    await page.waitForURL(employeeUrl);
    const current = new URL(page.url());
    const next = current.pathname + current.search + current.hash;
    assert.equal(await expired(), false);
    assert.equal(await dialog.isVisible(), false);

    // Revoke only the browser session through Supabase Auth. Server-side rejection is checked below.
    const revoked = await fetch(`${supabase}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${session.access_token}` },
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
    });
    assert.ok(revoked.ok, 'Local Supabase session revocation failed');
    const claims = JSON.parse(Buffer.from(session.access_token.split('.')[1], 'base64url').toString('utf8'));
    assert.ok(Number.isSafeInteger(claims.exp));
    const now = await page.evaluate(() => Date.now());
    // Advance Chromium to the normal refresh window while leaving server time and auth configuration intact.
    const advance = Math.max(0, claims.exp * 1000 - now) + 31000;
    assert.ok(advance <= 86431000, 'Unexpected fixture token lifetime');
    const [refresh] = await Promise.all([
      page.waitForResponse(response => isGrant(response, 'refresh_token'), { timeout: 30000 }),
      page.clock.fastForward(advance),
    ]);
    assert.equal(refresh.request().postDataJSON()?.refresh_token === session.refresh_token, true);
    assert.ok([400, 401, 403, 404].includes(refresh.status()), 'Supabase must reject the revoked refresh');
    assert.ok(['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired'].includes((await refresh.json()).error_code), 'Expected a session lifecycle rejection');
    await dialog.waitFor({ state: 'visible' });
    assert.equal(page.url(), current.href);
    assert.equal(await expired(), true);
    await dialog.getByRole('button', { name: 'Entrar novamente', exact: true }).click();
    await loginScreen.waitFor({ state: 'visible' });
    const loginUrl = new URL(page.url());
    assert.equal(loginUrl.pathname, '/login');
    assert.equal(loginUrl.searchParams.get('next'), next);
    const alert = field('auth.alert').and(page.locator('[data-kind="expired"]'));
    await alert.waitFor({ state: 'visible' });
    assert.equal((await field('auth.email').inputValue()) === email, true);
    await dialog.waitFor({ state: 'hidden' });

    const [returnedList] = await Promise.all([
      page.waitForResponse(response => response.url() === employees && response.request().method() === 'GET'),
      submit(),
    ]);
    await page.waitForURL(current.href);
    assert.equal(page.url(), current.href);
    await verifyList(returnedList);
    assert.equal(await expired(), false);
  } finally {
    try {
      await browser?.close();
    } finally {
      if (connected) {
        try {
          await db.query('delete from public.employees where id = $1', [employeeId]);
        } finally {
          await db.end();
        }
      }
    }
  }
}

try {
  // The disposable runner supplies the pre-seeded administrator and serves the configured normal-route debug build.
  // The employee schema, Auth revocation response, and shell wiring must be verified in the review fixture.
  await run();
  check.passed = true;
} catch {
  process.exitCode = 1;
}
process.stdout.write(`${JSON.stringify({ checks: [check] })}\n`);
