import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import pg from 'pg';

// Review candidate for target 2a4a9408b76768fbc30f44600097673d40c905a4.
// The runner serves the normal Angular build with SPA fallback and configures its
// jg-* meta tags, backend CORS, and migrated disposable Supabase project. It
// provisions QA_ADMIN_EMAIL as a confirmed user linked to an active administrator.
// The supplied snapshot omits routes.ts and employee-list.html. The browser tests
// exercise the actual routes and use the desktop selectors specified by A03.

const destination = '/admin/funcionarios';
const timeout = 15000;
const loopback = new Set(['127.0.0.1', '[::1]', 'localhost']);
const checks = [0, 1].map(index => ({ criterion_id: 'A01-AC09', index, passed: false }));

function required(name) {
  const value = process.env[name];
  assert.ok(value, `Missing ${name}`);
  return value;
}

function httpFixture(name) {
  const url = new URL(required(name));
  assert.ok(loopback.has(url.hostname));
  assert.ok(['http:', 'https:'].includes(url.protocol));
  assert.ok(!url.username && !url.password && !url.search && !url.hash);
  return url;
}

function dbFixture() {
  const url = new URL(required('QA_DB_URL'));
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
  assert.ok(loopback.has(url.hostname));
  assert.ok(!url.hash);
  // Connection options that can override the validated hostname are excluded.
  for (const key of url.searchParams.keys()) assert.equal(key, 'sslmode');
  return url.href;
}

async function check(index, run) {
  try {
    await run();
    checks[index].passed = true;
  } catch {
    // Assertion and runner errors can contain fixture details. Report booleans only.
  }
}

async function verifyLogin(page, frontend, api) {
  const email = required('QA_ADMIN_EMAIL');
  const password = required('QA_PASSWORD');
  const employeeId = randomUUID();
  const displayName = `Funcionário QA ${employeeId}`;
  const db = new pg.Client({ connectionString: dbFixture(), connectionTimeoutMillis: 5000, statement_timeout: 5000 });
  db.on('error', () => { process.exitCode = 1; });
  try {
    await db.connect();
    try {
      const inserted = await db.query(
        'INSERT INTO public.employees (id, display_name, active) VALUES ($1, $2, true)',
        [employeeId, displayName],
      );
      assert.equal(inserted.rowCount, 1);
      await page.getByTestId('auth.email').fill(email);
      await page.getByTestId('auth.password').fill(password);

      const apiBase = api.href.replace(/\/$/, '');
      const meUrl = `${apiBase}/admin/me`;
      const employeesUrl = `${apiBase}/admin/employees`;
      let meStatus;
      const statusAtEmployeeRequest = new Map();
      const observeResponse = response => {
        if (response.url() === meUrl && response.request().method() === 'GET') {
          meStatus = response.status();
        }
      };
      const observeRequest = request => {
        if (request.url() === employeesUrl && request.method() === 'GET') {
          statusAtEmployeeRequest.set(request, meStatus);
        }
      };
      page.on('response', observeResponse);
      page.on('request', observeRequest);
      try {
        const [employees] = await Promise.all([
          page.waitForResponse(response => response.url() === employeesUrl && response.request().method() === 'GET', { timeout }),
          page.getByTestId('auth.submit').click(),
        ]);
        assert.equal(statusAtEmployeeRequest.get(employees.request()), 200);
        assert.equal(employees.status(), 200);
        const { items } = await employees.json();
        assert.ok(Array.isArray(items));
        const employee = items.find(item => item?.id === employeeId);
        assert.equal(employee?.displayName, displayName);
        await page.waitForURL(url => url.origin === frontend.origin && url.pathname === destination, { timeout });
        await page.getByRole('heading', { level: 1, name: 'Funcionários', exact: true }).waitFor({ state: 'visible' });

        // Use the list's own search to accommodate fixtures with multiple pages.
        await page.getByTestId('emp-list.search').fill(employee.displayName);
        const table = page.getByTestId('emp-list.table');
        const row = table.getByTestId('emp-list.row').filter({
          has: page.getByText(employee.displayName, { exact: true }),
        });
        await table.waitFor({ state: 'visible' });
        await row.waitFor({ state: 'visible' });
      } finally {
        page.off('response', observeResponse);
        page.off('request', observeRequest);
      }
    } finally {
      await db.query('DELETE FROM public.employees WHERE id = $1 AND display_name = $2', [employeeId, displayName]);
    }
  } finally {
    await db.end();
  }
}

let browser;
let context;
try {
  const frontend = httpFixture('QA_FRONTEND_URL');
  const api = httpFixture('QA_API_URL');
  const supabase = httpFixture('QA_SUPABASE_URL');
  const origins = new Set([frontend.origin, api.origin, supabase.origin]);
  // Chromium resolves only literal loopback IPs and localhost. This also limits
  // redirect hops that Playwright's HTTP route handler may never receive.
  browser = await chromium.launch({
    headless: true,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:1'],
  });
  context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  context.setDefaultTimeout(timeout);
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return origins.has(url.origin) && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      ? route.continue() : route.abort();
  });
  await context.routeWebSocket('**/*', socket => socket.close());
  const page = await context.newPage();

  await check(0, async () => {
    const storage = await context.storageState();
    assert.equal(storage.cookies.length, 0);
    assert.equal(storage.origins.length, 0);
    const response = await page.goto(new URL(destination, frontend).href, { waitUntil: 'domcontentloaded' });
    assert.equal(response?.status(), 200);
    await page.waitForURL(url => url.origin === frontend.origin && url.pathname === '/login', { timeout });
    const login = page.getByTestId('auth.screen').and(page.locator('[data-view="login"]'));
    await login.waitFor({ state: 'visible' });
    const url = new URL(page.url());
    assert.equal(url.origin, frontend.origin);
    assert.equal(url.pathname, '/login');
    assert.deepEqual(url.searchParams.getAll('next'), [destination]);
  });

  await check(1, async () => {
    // Keep the destination set by the real guard in the original browser context.
    const login = new URL(page.url());
    assert.equal(login.origin, frontend.origin);
    assert.equal(login.pathname, '/login');
    await verifyLogin(page, frontend, api);
  });
} catch {
  process.exitCode = 1;
} finally {
  for (const resource of [context, browser]) {
    try {
      await resource?.close();
    } catch {
      process.exitCode = 1;
    }
  }
  if (checks.some(check => !check.passed)) process.exitCode = 1;
  process.stdout.write(`${JSON.stringify({ checks })}\n`);
}
