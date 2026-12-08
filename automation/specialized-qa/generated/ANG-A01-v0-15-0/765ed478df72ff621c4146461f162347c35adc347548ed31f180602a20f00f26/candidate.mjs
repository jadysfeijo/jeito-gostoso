import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const timeout = 30_000;

async function verifyNonAdminDenial() {
  const {
    QA_FRONTEND_URL: frontend,
    QA_SUPABASE_URL: supabase,
    QA_API_URL: api,
    QA_NONADMIN_EMAIL: email,
    QA_PASSWORD: password,
  } = process.env;

  assert.equal(frontend, 'http://qa-frontend:4200');
  assert.equal(supabase, 'http://qa-supabase:8000');
  assert.equal(api, 'http://qa-backend:3000');
  assert.ok(email && password);
  const allowedOrigins = new Set([frontend, supabase, api]);

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], timeout });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await context.route('**/*', route => {
        const origin = new URL(route.request().url()).origin;
        return allowedOrigins.has(origin) ? route.continue() : route.abort();
      });
      await context.routeWebSocket('**/*', socket => socket.close());

      const page = await context.newPage();
      page.setDefaultTimeout(timeout);
      const loginPage = await page.goto(`${frontend}/login`, { timeout });
      assert.equal(loginPage?.status(), 200);
      const emailField = page.getByTestId('auth.email');
      const passwordField = page.getByTestId('auth.password');
      const submit = page.getByTestId('auth.submit');
      await emailField.fill(email);
      await passwordField.fill(password);

      const [signIn, adminMe] = await Promise.all([
        page.waitForResponse(response => {
          const url = new URL(response.url());
          return url.origin === supabase && url.pathname === '/auth/v1/token' &&
            url.searchParams.get('grant_type') === 'password' && response.request().method() === 'POST';
        }, { timeout }),
        page.waitForResponse(response =>
          response.url() === `${api}/admin/me` && response.request().method() === 'GET',
        { timeout }),
        submit.click(),
      ]);

      assert.equal(signIn.status(), 200);
      const session = await signIn.json();
      assert.ok(session?.user?.email === email);
      const token = session?.access_token;
      assert.ok(typeof token === 'string' && token.trim().length > 0);
      assert.ok(await adminMe.request().headerValue('authorization') === `Bearer ${token}`);
      assert.equal(adminMe.status(), 403);

      const denied = page.getByTestId('state.access-denied');
      await denied.waitFor({ state: 'visible' });
      await denied.getByText(email, { exact: true }).waitFor({ state: 'visible' });
      assert.equal(await page.locator('jg-shell').count(), 0);
      assert.equal(await page.getByTestId('nav.painel').count(), 0);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

let passed = false;
try {
  await verifyNonAdminDenial();
  passed = true;
} catch {
  process.exitCode = 1;
}
process.stdout.write(JSON.stringify({ checks: [{ criterion_id: 'A01-AC06', index: 0, passed }] }) + '\n');
