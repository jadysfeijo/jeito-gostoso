import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const timeout = 30_000;

async function checkInvalidCredentials() {
  const { QA_FRONTEND_URL, QA_SUPABASE_URL, QA_API_URL, QA_ADMIN_EMAIL, QA_PASSWORD } = process.env;
  assert.equal(QA_FRONTEND_URL, 'http://qa-frontend:4200');
  assert.equal(QA_SUPABASE_URL, 'http://qa-supabase:8000');
  assert.equal(QA_API_URL, 'http://qa-backend:3000');
  assert.ok(QA_ADMIN_EMAIL && QA_PASSWORD);

  const allowedOrigins = new Set([QA_FRONTEND_URL, QA_SUPABASE_URL, QA_API_URL]);
  const wrongPassword = QA_PASSWORD === 'Synthetic-wrong-password-1'
    ? 'Synthetic-wrong-password-2'
    : 'Synthetic-wrong-password-1';
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], timeout });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      context.setDefaultTimeout(timeout);
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        return url.protocol === 'http:' && allowedOrigins.has(url.origin)
          ? route.continue()
          : route.abort();
      });
      const page = await context.newPage();
      const navigation = await page.goto(`${QA_FRONTEND_URL}/login`);
      assert.ok(navigation?.ok());

      const email = page.getByTestId('auth.email');
      const password = page.getByTestId('auth.password');
      await email.fill(QA_ADMIN_EMAIL);
      await password.fill(wrongPassword);

      const [response] = await Promise.all([
        page.waitForResponse(response => {
          const url = new URL(response.url());
          return url.origin === QA_SUPABASE_URL
            && url.pathname === '/auth/v1/token'
            && url.searchParams.get('grant_type') === 'password'
            && response.request().method() === 'POST';
        }, { timeout }),
        page.getByTestId('auth.submit').click(),
      ]);
      const submitted = response.request().postDataJSON();
      assert.equal(submitted?.email, QA_ADMIN_EMAIL);
      assert.equal(submitted?.password, wrongPassword);
      assert.equal(response.status(), 400);
      assert.equal((await response.json())?.error_code, 'invalid_credentials');

      const alert = page.getByTestId('auth.alert');
      await alert.waitFor({ state: 'visible' });
      assert.equal(await alert.getAttribute('data-kind'), 'invalid');
      assert.equal(await email.inputValue(), QA_ADMIN_EMAIL);
      assert.equal(await password.inputValue(), '');
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

let passed = false;
try {
  await checkInvalidCredentials();
  passed = true;
} catch {
  process.exitCode = 1;
}
process.stdout.write(JSON.stringify({ checks: [{ criterion_id: 'A01-AC02', index: 0, passed }] }) + '\n');
