import { test, expect } from '@playwright/test';
import { APP, isolateBackend, mockApi } from './helpers.mjs';

test('[A01-AC07] a 503 from the admin API shows an unavailable alert and keeps the user on login', async ({ page }) => {
  const email = 'admin@example.test';
  await isolateBackend(page);
  await mockApi(page, '/auth/v1/token', 200, {
    access_token: 'test-access-token',
    refresh_token: 'test-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    user: { id: 'test-admin', email },
  }, 'supabase');
  await mockApi(page, '/admin/me', 503, { message: 'Authentication is not configured' });

  await page.goto(APP + '/login');
  await page.getByTestId('auth.email').fill(email);
  await page.getByTestId('auth.password').fill('test-password');
  const [profile] = await Promise.all([
    page.waitForResponse(response => response.url() === 'http://api.test/admin/me' && response.request().method() === 'GET'),
    page.getByTestId('auth.submit').click(),
  ]);

  expect(profile.status()).toBe(503);
  await expect(page.getByTestId('auth.alert')).toHaveAttribute('data-kind', 'unavailable');
  await expect(page).toHaveURL(APP + '/login');
  await expect(page.getByTestId('nav.painel')).toHaveCount(0);
});
