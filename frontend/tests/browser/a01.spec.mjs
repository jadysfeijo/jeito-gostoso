import { expect, test } from '@playwright/test';

const origin = process.env.A01_FRONTEND_URL ?? 'http://localhost:4200';
const email = 'a01-admin@example.test';
const password = 'Test-password-42';
const employees = '/admin/funcionarios?status=ativos#lista';
const user = { id: 'b13fc498-37ba-41b1-bc81-bf8613052bca', email, user_metadata: {}, app_metadata: {} };
const accessToken = [
  { alg: 'HS256', typ: 'JWT' },
  { sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 },
].map(part => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.') + '.dGVzdA';

async function configure(page) {
  await page.route(url => url.origin === origin && ['/login', '/admin/funcionarios', '/login/recuperar', '/login/nova-senha'].includes(url.pathname),
    async route => {
      if (!route.request().isNavigationRequest()) return route.continue();
      const response = await route.fetch();
      const body = (await response.text())
        .replace('name="jg-supabase-url" content=""', `name="jg-supabase-url" content="${origin}"`)
        .replace('name="jg-supabase-public-key" content=""', 'name="jg-supabase-public-key" content="browser-test-key"');
      await route.fulfill({ response, body });
    });
}

async function fillLogin(page) {
  await page.getByTestId('auth.email').fill(email);
  await page.getByTestId('auth.password').fill(password);
}

function sessionResponse(route) {
  return route.fulfill({
    json: { access_token: accessToken, refresh_token: 'browser-test-refresh', token_type: 'bearer', expires_in: 3600, user },
  });
}

async function acceptPassword(page) {
  await page.route('**/auth/v1/token?grant_type=password', sessionResponse);
}

function rejectPassword(route) {
  return route.fulfill({ status: 400, json: { code: 'invalid_credentials', msg: 'Invalid login credentials' } });
}

test.beforeEach(async ({ page }) => {
  await configure(page);
});

test('[A01-AC01] empty submit marks both fields invalid and sends no Supabase request', async ({ page }) => {
  const requests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/auth/v1/')) requests.push(request.url());
  });
  await page.goto(origin + '/login');
  await page.getByTestId('auth.submit').click();
  await expect(page.getByText('Informe seu e-mail.', { exact: true })).toBeVisible();
  await expect(page.getByText('Informe sua senha.', { exact: true })).toBeVisible();
  await expect(page.getByTestId('auth.email')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByTestId('auth.password')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByTestId('auth.email')).toBeFocused();
  expect(requests).toEqual([]);
});

test('[A01-AC02] rejected credentials preserve email and clear and refocus password', async ({ page }) => {
  await page.route('**/auth/v1/token?grant_type=password', rejectPassword);
  await page.goto(origin + '/login');
  await fillLogin(page);
  await page.getByTestId('auth.submit').click();
  await expect(page.getByTestId('auth.alert')).toHaveAttribute('data-kind', 'invalid');
  await expect(page.getByTestId('auth.email')).toHaveValue(email);
  await expect(page.getByTestId('auth.password')).toHaveValue('');
  await expect(page.getByTestId('auth.password')).toBeFocused();
});

test('[A01-AC03] the password toggle reveals and hides the same value', async ({ page }) => {
  await page.goto(origin + '/login');
  const field = page.getByTestId('auth.password');
  const toggle = page.getByTestId('auth.password-toggle');
  await field.fill(password);
  await expect(field).toHaveAttribute('type', 'password');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(field).toHaveAttribute('type', 'text');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle).toBeFocused();
  await toggle.click();
  await expect(field).toHaveAttribute('type', 'password');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(field).toHaveValue(password);
});

test('[A01-AC04] submit locks both fields until the password request settles', async ({ page }) => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/auth/v1/token?grant_type=password', async route => {
    await pending;
    await rejectPassword(route);
  });
  await page.goto(origin + '/login');
  await fillLogin(page);
  const submit = page.getByTestId('auth.submit');
  try {
    await Promise.all([page.waitForRequest('**/auth/v1/token?grant_type=password'), submit.click()]);
    await expect(submit).toBeDisabled();
    await expect(submit).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByTestId('auth.email')).toBeDisabled();
    await expect(page.getByTestId('auth.password')).toBeDisabled();
  } finally {
    release();
  }
  await expect(submit).toBeEnabled();
  await expect(submit).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByTestId('auth.email')).toBeEnabled();
  await expect(page.getByTestId('auth.password')).toBeEnabled();
});

test('[A01-AC05] a successful profile check activates Painel navigation', async ({ page }) => {
  await acceptPassword(page);
  await page.route('**/admin/me', route => route.fulfill({ json: { id: user.id } }));
  await page.goto(origin + '/login');
  await fillLogin(page);
  await page.getByTestId('auth.submit').click();
  await expect(page).toHaveURL(origin + '/admin');
  await expect(page.locator('[data-testid="nav.painel"][aria-current="page"]').first()).toBeAttached();
});

for (const status of [403, 503]) {
  test(status === 403 ? '[A01-AC06] forbidden profile shows the account and denies access'
    : '[A01-AC07] unavailable profile shows an alert and denies access', async ({ page }) => {
    await acceptPassword(page);
    await page.route('**/admin/me', route => route.fulfill({ status, json: { statusCode: status } }));
    await page.goto(origin + '/login');
    await fillLogin(page);
    await page.getByTestId('auth.submit').click();
    if (status === 403) {
      await expect(page.getByTestId('state.access-denied')).toContainText(email);
    } else {
      await expect(page.getByTestId('auth.alert')).toHaveAttribute('data-kind', 'unavailable');
    }
    await expect(page).toHaveURL(origin + '/login');
    await expect(page.getByTestId('nav.painel')).toHaveCount(0);
  });
}

test('[A01-AC08] offline submit preserves both values and shows a network alert', async ({ page, context }) => {
  await page.goto(origin + '/login');
  await fillLogin(page);
  await context.setOffline(true);
  try {
    await page.getByTestId('auth.submit').click();
    await expect(page.getByTestId('auth.alert')).toHaveAttribute('data-kind', 'network');
    await expect(page.getByTestId('auth.email')).toHaveValue(email);
    await expect(page.getByTestId('auth.password')).toHaveValue(password);
  } finally {
    await context.setOffline(false);
  }
});

test('[A01-AC05] [A01-AC09] protected employees deep link returns to the same path, query and fragment', async ({ page }) => {
  await acceptPassword(page);
  await page.route('**/admin/me', route => route.fulfill({ json: { id: user.id } }));
  await page.route('**/admin/employees', route => route.fulfill({ json: { items: [], total: 0 } }));
  await page.goto(origin + employees);
  await expect(page.getByTestId('auth.submit')).toBeVisible();
  expect(new URL(page.url()).searchParams.get('next')).toBe(employees);
  await fillLogin(page);
  await page.getByTestId('auth.submit').click();
  await expect(page).toHaveURL(origin + employees);
  await expect(page.locator('[data-testid="nav.funcionarios"][aria-current="page"]').first()).toBeAttached();
});

test('[A01-AC10] a 401 during protected navigation offers re-login at the original destination', async ({ page }) => {
  let profileStatus = 200;
  await acceptPassword(page);
  await page.route('**/admin/me', route => route.fulfill({ status: profileStatus, json: { id: user.id } }));
  await page.route('**/auth/v1/logout?scope=local', route => route.fulfill({ status: 204 }));
  await page.route('**/admin/employees', route => route.fulfill({ json: { items: [] } }));
  await page.goto(origin + employees);
  await fillLogin(page);
  await page.getByTestId('auth.submit').click();
  await expect(page).toHaveURL(origin + employees);

  profileStatus = 401;
  await page.locator('[data-testid="nav.terminais"]:visible').click();
  const dialog = page.getByRole('dialog', { name: 'Sua sessão expirou' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Entrar novamente' }).click();

  await expect(page.getByTestId('auth.alert')).toHaveAttribute('data-kind', 'expired');
  await expect(page.getByTestId('auth.email')).toHaveValue(email);
  expect(new URL(page.url()).searchParams.get('next')).toBe(employees);
  profileStatus = 200;
  await page.getByTestId('auth.password').fill(password);
  await page.getByTestId('auth.submit').click();
  await expect(page).toHaveURL(origin + employees);
});

test('[A01-AC12] short and mismatched passwords are rejected before any update', async ({ page }) => {
  const updates = [];
  await page.route('**/auth/v1/verify', sessionResponse);
  await page.route('**/auth/v1/user', route => {
    updates.push(route.request().method());
    return route.abort();
  });
  await page.goto(origin + '/login/nova-senha?type=recovery&token_hash=browser-test');
  const submit = page.getByTestId('auth.reset-submit');
  const newPassword = page.getByTestId('auth.new-password');
  const confirmation = page.getByTestId('auth.confirm-password');
  await newPassword.fill('1234567');
  await confirmation.fill('1234567');
  await submit.click();
  await expect(newPassword).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeVisible();

  await newPassword.fill(password);
  await submit.click();
  await expect(confirmation).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('As senhas não conferem. Digite a mesma senha nos dois campos.')).toBeVisible();
  expect(updates).toEqual([]);
});

test('[A01-AC13] a rejected recovery token leads to the request-new-link form', async ({ page }) => {
  await page.route('**/auth/v1/verify', route => route.fulfill({
    status: 403,
    json: { code: 'otp_expired', msg: 'Token has expired or is invalid' },
  }));
  await page.goto(origin + '/login/nova-senha?type=recovery&token_hash=rejected');
  await expect(page.getByTestId('auth.reset-invalid')).toBeVisible();
  await page.getByTestId('auth.request-new-link').click();
  await expect(page).toHaveURL(origin + '/login/recuperar');
  await expect(page.getByTestId('auth.forgot-email')).toBeVisible();
});

test('[A01-AC11] recovery confirmation uses the same copy for existing and unknown accounts', async ({ page }) => {
  const unknown = 'unknown@example.test';
  await page.route('**/auth/v1/recover?**', route => {
    const requestedEmail = route.request().postDataJSON().email;
    return requestedEmail === email
      ? route.fulfill({ json: {} })
      : route.fulfill({ status: 400, json: { code: 'user_not_found', msg: 'User not found' } });
  });

  const confirmations = [];
  for (const address of [email, unknown]) {
    await page.goto(origin + '/login/recuperar');
    await page.getByTestId('auth.forgot-email').fill(address);
    await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/auth/v1/recover'),
      page.getByTestId('auth.forgot-submit').click(),
    ]);
    const confirmation = page.getByTestId('auth.forgot-sent');
    await expect(confirmation).toBeVisible();
    await expect(confirmation).toContainText(address);
    confirmations.push((await confirmation.innerText()).replace(address, '<email>'));
  }
  expect(confirmations[0]).toBe(confirmations[1]);
});

test('[A01-AC14] successful password update signs out of recovery and shows resetDone on login', async ({ page }) => {
  await page.route('**/auth/v1/verify', sessionResponse);
  await page.route('**/auth/v1/user', async route => {
    expect(route.request().method()).toBe('PUT');
    expect(route.request().postDataJSON().password).toBe(password);
    await route.fulfill({ json: user });
  });
  await page.route('**/auth/v1/logout?scope=local', route => route.fulfill({ status: 204 }));

  await page.goto(origin + '/login/nova-senha?type=recovery&token_hash=browser-test');
  await page.getByTestId('auth.new-password').fill(password);
  await page.getByTestId('auth.confirm-password').fill(password);
  await Promise.all([
    page.waitForResponse('**/auth/v1/logout?scope=local'),
    page.getByTestId('auth.reset-submit').click(),
  ]);
  await page.getByTestId('auth.go-to-login').click();
  await expect(page.getByTestId('auth.alert')).toHaveAttribute('data-kind', 'resetDone');

  await page.goto(origin + employees);
  await expect(page.getByTestId('auth.submit')).toBeVisible();
  await expect(page.getByTestId('nav.painel')).toHaveCount(0);
});

test('[A01-AC15] the brand is hidden on mobile and to the left of the form on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + '/login');
  const brand = page.locator('.auth-brand');
  const form = page.locator('.auth-form');
  await expect(brand).toBeHidden();
  await expect(form).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(brand).toBeVisible();
  const brandBox = await brand.boundingBox();
  const formBox = await form.boundingBox();
  expect(formBox.x).toBeGreaterThanOrEqual(brandBox.x + brandBox.width);
});
