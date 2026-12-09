import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

test('[CI-SMOKE] fixture build renders the admin dashboard', async ({ page }) => {
  await page.goto(FIXTURE + '/admin');
  await expect(page.getByRole('heading', { name: 'Painel' })).toBeVisible();
});

test('[CI-SMOKE] app build renders the login screen with the backend mocked', async ({ page }) => {
  await isolateBackend(page);
  await page.goto(APP + '/login');
  await expect(page.getByTestId('auth.screen')).toBeVisible();
});

test('[CI-SMOKE] mocked backend answers requests made by the page', async ({ page }) => {
  await isolateBackend(page);
  await mockApi(page, '/admin/me', 200, { ok: true });
  await page.goto(APP + '/login');
  const result = await page.evaluate(async () => {
    const r = await fetch('http://api.test/admin/me', { headers: { Authorization: 'Bearer t' } });
    const other = await fetch('http://api.test/unmocked');
    return { status: r.status, body: await r.json(), other: other.status };
  });
  expect(result).toEqual({ status: 200, body: { ok: true }, other: 503 });
});
