import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const employeesPath = '/admin/funcionarios';
const timeout = 30000;
const fixtureOrigins = new Set([
  'http://qa-frontend:4200',
  'http://qa-backend:3000',
  'http://qa-supabase:8000',
]);

async function checkSignedOutRedirect() {
  const frontend = process.env.QA_FRONTEND_URL;
  assert.equal(frontend, 'http://qa-frontend:4200');
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], timeout });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await context.route('**/*', route => {
        const { origin } = new URL(route.request().url());
        return fixtureOrigins.has(origin) ? route.continue() : route.abort();
      });
      const page = await context.newPage();
      await page.goto(new URL(employeesPath, frontend).href, {
        waitUntil: 'domcontentloaded',
        timeout,
      });
      await page.waitForURL(url => url.origin === frontend && url.pathname === '/login', { timeout });
      const login = page.getByTestId('auth.screen').and(page.locator('[data-view="login"]'));
      await login.waitFor({ state: 'visible', timeout });
      await login.getByTestId('auth.email').waitFor({ state: 'visible', timeout });

      const finalUrl = new URL(page.url());
      assert.equal(finalUrl.origin, frontend);
      assert.equal(finalUrl.pathname, '/login');
      assert.deepEqual(finalUrl.searchParams.getAll('next'), [employeesPath]);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

let passed = false;
try {
  await checkSignedOutRedirect();
  passed = true;
} catch {
  process.exitCode = 1;
}
process.stdout.write(JSON.stringify({ checks: [{ criterion_id: 'A01-AC09', index: 0, passed }] }) + '\n');
