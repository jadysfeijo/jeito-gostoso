import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const timeout = 15000;
const allowedOrigins = new Set([
  'http://qa-frontend:4200',
  'http://qa-supabase:8000',
  'http://qa-backend:3000',
]);

async function verifyRecoveryNavigation() {
  const frontend = process.env.QA_FRONTEND_URL;
  assert.equal(frontend, 'http://qa-frontend:4200');
  const resetUrl = new URL('/login/nova-senha', frontend).href;
  const recoveryUrl = new URL('/login/recuperar', frontend).href;

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], timeout });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await context.route('**/*', route => {
        const { origin } = new URL(route.request().url());
        return allowedOrigins.has(origin) ? route.continue() : route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(timeout);
      page.setDefaultNavigationTimeout(timeout);

      const response = await page.goto(`${resetUrl}?error=expired`);
      assert.ok(response?.ok(), 'The reset page must load successfully');
      const invalid = page.getByTestId('auth.reset-invalid');
      await invalid.waitFor({ state: 'visible' });
      assert.equal(page.url(), resetUrl);

      await invalid.getByTestId('auth.request-new-link').and(
        page.getByRole('link', { name: 'Solicitar novo link', exact: true }),
      ).click();
      await page.waitForURL(url => url.href === recoveryUrl);
      await page.getByRole('heading', { name: 'Recuperar senha', exact: true }).waitFor({ state: 'visible' });
      const form = page.locator('form').filter({ has: page.getByTestId('auth.forgot-email') });
      await form.getByTestId('auth.forgot-email').waitFor({ state: 'visible' });
      await form.getByTestId('auth.forgot-submit').waitFor({ state: 'visible' });
      assert.equal(page.url(), recoveryUrl);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

const check = { criterion_id: 'A01-AC13', index: 0, passed: false };
try {
  await verifyRecoveryNavigation();
  check.passed = true;
} catch {
  process.exitCode = 1;
}
process.stdout.write(`${JSON.stringify({ checks: [check] })}\n`);
