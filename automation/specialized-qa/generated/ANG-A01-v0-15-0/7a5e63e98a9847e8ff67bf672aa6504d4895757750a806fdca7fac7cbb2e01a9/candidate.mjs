import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';

const timeout = 30000;
const resetPath = '/login/nova-senha';
const protectedPath = '/admin/funcionarios';

function fixtureOrigin(name, expected) {
  const value = process.env[name];
  assert.ok(value === expected);
  return value;
}

function required(name) {
  const value = process.env[name];
  assert.ok(value);
  return value;
}

function sessionId(token) {
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  assert.ok(typeof claims.session_id === 'string' && claims.session_id.length > 0);
  return claims.session_id;
}

async function runCheck() {
  const frontend = fixtureOrigin('QA_FRONTEND_URL', 'http://qa-frontend:4200');
  const supabase = fixtureOrigin('QA_SUPABASE_URL', 'http://qa-supabase:8000');
  const api = fixtureOrigin('QA_API_URL', 'http://qa-backend:3000');
  const email = required('QA_ADMIN_EMAIL');
  const password = required('QA_PASSWORD');
  const serviceKey = required('QA_SERVICE_KEY');
  const allowedOrigins = new Set([frontend, supabase, api]);
  const regularKey = `sb-${new URL(supabase).hostname.split('.')[0]}-auth-token`;
  const recoveryKey = 'jg-recovery';
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], timeout });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await context.route('**/*', route => {
        const { origin } = new URL(route.request().url());
        return allowedOrigins.has(origin) ? route.continue() : route.abort('blockedbyclient');
      });
      const page = await context.newPage();
      page.setDefaultTimeout(timeout);
      page.setDefaultNavigationTimeout(timeout);
      const field = id => page.getByTestId(id);
      const isAuth = (request, method, path) => {
        const url = new URL(request.url());
        return url.origin === supabase && url.pathname === `/auth/v1/${path}` && request.method() === method;
      };
      const readStorage = (area, key) => page.evaluate(({ area, key }) => window[area].getItem(key), { area, key });

      async function navigateWithinDocument(url) {
        // Stage same-document entries so native Back delivers popstate to Angular's running router.
        await page.evaluate(url => {
          const currentUrl = location.href;
          const currentState = history.state;
          history.pushState(null, '', url);
          history.pushState(currentState, '', currentUrl);
          history.back();
        }, url);
      }

      await page.goto(`${frontend}/login`);
      await field('auth.email').fill(email);
      await field('auth.password').fill(password);
      await field('auth.submit').click();
      await page.waitForURL(`${frontend}/admin`);
      const activePanel = page.locator('[data-testid="nav.painel"][aria-current="page"]');
      await activePanel.waitFor({ state: 'visible' });
      const signedInDocument = await page.evaluateHandle(() => document);
      const regular = JSON.parse(await readStorage('localStorage', regularKey));
      assert.ok(regular?.access_token && regular.refresh_token && regular.user?.id);
      assert.equal(regular.user.email, email);

      const setup = createClient(supabase, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: {
          fetch(input, init) {
            const url = new URL(input instanceof Request ? input.url : input);
            assert.ok(url.origin === supabase && url.pathname === '/auth/v1/admin/generate_link');
            const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
            if (serviceKey.startsWith('sb_') && headers.get('authorization') === `Bearer ${serviceKey}`) {
              headers.delete('authorization');
            }
            return fetch(input, { ...init, headers, redirect: 'error', signal: AbortSignal.timeout(timeout) });
          },
        },
      });
      const { data, error } = await setup.auth.admin.generateLink({
        type: 'recovery', email, options: { redirectTo: `${frontend}${resetPath}` },
      });
      const tokenHash = data?.properties?.hashed_token;
      assert.ok(!error && typeof tokenHash === 'string' && tokenHash.length > 0);
      assert.equal(data.user?.id, regular.user.id);
      const recoveryUrl = new URL(resetPath, frontend);
      recoveryUrl.search = new URLSearchParams({ type: 'recovery', token_hash: tokenHash });
      const [verified] = await Promise.all([
        page.waitForResponse(response => isAuth(response.request(), 'POST', 'verify')),
        navigateWithinDocument(recoveryUrl.href),
      ]);
      assert.equal(verified.status(), 200);
      const verification = verified.request().postDataJSON();
      assert.ok(verification.type === 'recovery' && verification.token_hash === tokenHash);
      const recovery = await verified.json();
      assert.ok(recovery.access_token && recovery.refresh_token);
      assert.equal(recovery.user?.id, regular.user.id);
      assert.notEqual(sessionId(recovery.access_token), sessionId(regular.access_token));
      await field('auth.new-password').waitFor({ state: 'visible' });
      await field('auth.confirm-password').waitFor({ state: 'visible' });
      assert.equal(page.url(), `${frontend}${resetPath}`);
      assert.ok(await signedInDocument.evaluate(original => original === document));
      const retained = JSON.parse(await readStorage('localStorage', regularKey));
      assert.ok(retained?.access_token === regular.access_token);

      async function assertStorageCleared(includeRegular) {
        const clean = await page.evaluate(({ keys, tokens }) => {
          return [localStorage, sessionStorage].every(storage =>
            keys.every(key => storage.getItem(key) === null && storage.getItem(`${key}-user`) === null && storage.getItem(`${key}-code-verifier`) === null) &&
            Object.values(storage).every(value => tokens.every(token => !value.includes(token))),
          );
        }, {
          keys: includeRegular ? [regularKey, recoveryKey] : [recoveryKey],
          tokens: includeRegular
            ? [regular.access_token, regular.refresh_token, recovery.access_token, recovery.refresh_token]
            : [recovery.access_token, recovery.refresh_token],
        });
        assert.equal(clean, true);
      }
      await assertStorageCleared(false);

      const freshPassword = `Qa9!${randomBytes(18).toString('hex')}`;
      await field('auth.new-password').fill(freshPassword);
      await field('auth.confirm-password').fill(freshPassword);
      const events = [];
      const relevant = request => isAuth(request, 'PUT', 'user') || isAuth(request, 'POST', 'logout');
      const onRequest = request => { if (relevant(request)) events.push({ request }); };
      const onResponse = response => { if (relevant(response.request())) events.push({ response }); };
      page.on('request', onRequest);
      page.on('response', onResponse);
      try {
        await field('auth.reset-submit').click();
        await field('auth.reset-done').waitFor({ state: 'visible' });
      } finally {
        page.off('request', onRequest);
        page.off('response', onResponse);
      }
      assert.equal(events.length, 6);
      const [update, updated, regularLogout, regularLoggedOut, recoveryLogout, recoveryLoggedOut] = events;
      assert.ok(update.request && isAuth(update.request, 'PUT', 'user'));
      assert.ok(update.request.postDataJSON()?.password === freshPassword);
      assert.ok(await update.request.headerValue('authorization') === `Bearer ${recovery.access_token}`);
      assert.ok(updated.response?.request() === update.request);
      assert.equal(updated.response.status(), 200);
      assert.equal((await updated.response.json()).id, regular.user.id);
      for (const [sent, received, token] of [
        [regularLogout, regularLoggedOut, regular.access_token],
        [recoveryLogout, recoveryLoggedOut, recovery.access_token],
      ]) {
        assert.ok(sent.request && isAuth(sent.request, 'POST', 'logout'));
        assert.equal(new URL(sent.request.url()).searchParams.get('scope'), 'local');
        assert.ok(await sent.request.headerValue('authorization') === `Bearer ${token}`);
        assert.ok(received.response?.request() === sent.request);
        assert.ok(received.response.ok());
      }
      await assertStorageCleared(true);

      await field('auth.go-to-login').click();
      await page.waitForURL(`${frontend}/login`);
      await page.locator('[data-testid="auth.alert"][data-kind="resetDone"]').waitFor({ state: 'visible' });
      assert.ok(await signedInDocument.evaluate(original => original === document));

      async function assertProtectedRedirect(navigate) {
        const requests = [];
        const record = request => {
          const { origin } = new URL(request.url());
          if (origin === api || origin === supabase) requests.push(request);
        };
        page.on('request', record);
        try {
          await Promise.all([
            page.waitForURL(url => url.origin === frontend && url.pathname === '/login' && url.searchParams.get('next') === protectedPath),
            navigate(`${frontend}${protectedPath}`),
          ]);
          await field('auth.submit').waitFor({ state: 'visible' });
          assert.equal(await page.locator('jg-shell').count(), 0);
          await assertStorageCleared(true);
          for (const request of requests) {
            const bearer = await request.headerValue('authorization');
            assert.ok(bearer !== `Bearer ${regular.access_token}` && bearer !== `Bearer ${recovery.access_token}`);
            const url = new URL(request.url());
            if (url.origin === api && url.pathname.startsWith('/admin/')) assert.equal(bearer, null);
          }
        } finally {
          page.off('request', record);
        }
      }

      await assertProtectedRedirect(navigateWithinDocument);
      assert.ok(await signedInDocument.evaluate(original => original === document));
      await signedInDocument.dispose();
      await page.reload();
      await field('auth.submit').waitFor({ state: 'visible' });
      await assertStorageCleared(true);
      await assertProtectedRedirect(url => page.goto(url));
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

let passed = false;
try {
  await runCheck();
  passed = true;
} catch {
  process.exitCode = 1;
}
process.stdout.write(JSON.stringify({ checks: [{ criterion_id: 'A01-AC14', index: 0, passed }] }) + '\n');
