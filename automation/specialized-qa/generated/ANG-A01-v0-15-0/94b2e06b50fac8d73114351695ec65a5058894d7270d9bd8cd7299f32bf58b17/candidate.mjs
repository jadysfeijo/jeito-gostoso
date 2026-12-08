import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

// Fixture assumptions: QA_ADMIN_EMAIL is already seeded and recognized by jg_is_admin.
// The runner owns fixture disposal and serves the real Angular build with the
// fixture metadata configured. Supabase must allow the frontend reset redirect.
// The local Supabase mail catcher is assumed to be Mailpit on port 54324.
// This module has not been executed.

const checks = [0, 1].map(index => ({ criterion_id: 'A01-AC14', index, passed: false }));
const loopback = new Set(['127.0.0.1', '[::1]']);

function required(name) {
  const value = process.env[name];
  assert.ok(value, `Missing ${name}`);
  return value;
}

function fixtureUrl(value, protocols) {
  const url = new URL(value);
  assert.ok(protocols.includes(url.protocol) && loopback.has(url.hostname));
  return url;
}

function httpUrl(value) {
  const url = fixtureUrl(value, ['http:', 'https:']);
  assert.ok(!url.username && !url.password);
  return url;
}

function baseUrl(name) {
  const url = httpUrl(required(name));
  assert.ok(!url.search && !url.hash);
  return url.href.replace(/\/$/, '');
}

function localFetch(url, options = {}) {
  return fetch(httpUrl(url), { ...options, redirect: 'manual', signal: AbortSignal.timeout(8000) });
}

function claims(token) {
  const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  assert.match(payload.session_id, /^[\da-f-]{36}$/i);
  assert.ok(Number.isFinite(payload.exp));
  return payload;
}

function sessionFrom(body) {
  assert.ok(typeof body.access_token === 'string' && typeof body.refresh_token === 'string');
  return { access: body.access_token, refresh: body.refresh_token, claims: claims(body.access_token) };
}

async function visible(locator) {
  await locator.waitFor({ state: 'visible' });
  assert.ok(await locator.isVisible());
}

async function getMailLink(mail, resetUrl, authBase, email, oldIds) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const messages = await mail('/api/v1/messages');
    assert.ok(Array.isArray(messages.messages));
    for (const message of messages.messages) {
      if (oldIds.has(message.ID) || !message.To?.some(to => to.Address?.toLowerCase() === email.toLowerCase())) continue;
      const detail = await mail(`/api/v1/message/${encodeURIComponent(message.ID)}`);
      const matches = `${detail.HTML ?? ''}\n${detail.Text ?? ''}`.matchAll(/https?:\/\/[^\s<>"']+/g);
      for (const [candidate] of matches) {
        let link;
        try { link = httpUrl(candidate.replace(/&amp;|&#38;|&#x26;/gi, '&')); } catch { continue; }
        if (link.origin === resetUrl.origin && link.pathname === resetUrl.pathname &&
            link.searchParams.get('type') === 'recovery' && link.searchParams.has('token_hash')) return link;
        if (link.origin + link.pathname !== `${authBase}/verify` ||
            link.searchParams.get('type') !== 'recovery' || !link.searchParams.has('token')) continue;
        assert.equal(link.searchParams.get('redirect_to'), resetUrl.href);
        return link;
      }
    }
    await delay(250);
  }
  throw new Error('Recovery email did not arrive');
}

let browser;
let context;
let db;
try {
  const [{ chromium }, { default: pg }] = await Promise.all([import('playwright'), import('pg')]);
  const frontend = baseUrl('QA_FRONTEND_URL');
  const api = baseUrl('QA_API_URL');
  const supabase = baseUrl('QA_SUPABASE_URL');
  const anonKey = required('QA_ANON_KEY');
  const email = required('QA_ADMIN_EMAIL');
  const password = required('QA_PASSWORD');
  const dbUrl = fixtureUrl(required('QA_DB_URL'), ['postgres:', 'postgresql:']);
  // Reject connection-string options that can override the validated host.
  assert.ok(!dbUrl.search && !dbUrl.hash);
  const newPassword = `Qa9!${randomUUID()}`;
  const frontendOrigin = new URL(frontend).origin;
  const authBase = `${supabase}/auth/v1`;
  const resetUrl = new URL('/login/nova-senha', frontend);
  const adminMe = `${api}/admin/me`;
  const mailOrigin = new URL(supabase);
  mailOrigin.protocol = 'http:';
  mailOrigin.port = '54324';
  const mail = async path => {
    const response = await localFetch(new URL(path, mailOrigin));
    assert.equal(response.status, 200);
    return response.json();
  };
  const adminStatus = async session => {
    const response = await localFetch(adminMe, {
      headers: { Authorization: `Bearer ${session.access}` }, cache: 'no-store',
    });
    return { status: response.status, id: response.ok ? (await response.json()).id : undefined };
  };

  browser = await chromium.launch({ headless: true, args: ['--disable-background-networking', '--no-proxy-server'] });
  context = await browser.newContext({ serviceWorkers: 'block' });
  const origins = new Set([frontendOrigin, new URL(api).origin, new URL(supabase).origin]);
  await context.routeWebSocket('**/*', socket => socket.close());
  await context.route('**/*', async route => {
    const request = route.request();
    if (!origins.has(new URL(request.url()).origin)) return route.abort();
    // Pass through live responses. Stop redirects before Chromium can follow them.
    const response = await route.fetch({ maxRedirects: 0, timeout: 12000 }).catch(() => null);
    if (!response || (response.status() >= 300 && response.status() < 400 && response.status() !== 304)) return route.abort();
    await route.fulfill({ response });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const field = id => page.getByTestId(id);
  const observe = (url, method, predicate = () => true) => page.waitForResponse(response => {
    const actual = new URL(response.url());
    return actual.origin + actual.pathname === url && response.request().method() === method && predicate(actual);
  });
  const beforeMail = await mail('/api/v1/messages');
  assert.ok(Array.isArray(beforeMail.messages));
  const oldIds = new Set(beforeMail.messages.map(message => message.ID));

  await page.goto(new URL('/login', frontend).href);
  await field('auth.email').fill(email);
  await field('auth.password').fill(password);
  const [loginResponse, loginBaseline] = await Promise.all([
    observe(`${authBase}/token`, 'POST', url => url.searchParams.get('grant_type') === 'password'),
    observe(adminMe, 'GET'),
    field('auth.submit').click(),
  ]);
  assert.equal(loginResponse.status(), 200);
  assert.equal(loginBaseline.status(), 200);
  const regular = sessionFrom(await loginResponse.json());
  assert.ok((await loginBaseline.request().headerValue('authorization')) === `Bearer ${regular.access}`);
  assert.equal((await loginBaseline.json()).id, regular.claims.sub);
  await page.waitForURL(url => url.origin === frontendOrigin && url.pathname === '/admin');
  const storageKey = await page.evaluate(access => Object.keys(localStorage).find(key => {
    try { return JSON.parse(localStorage.getItem(key))?.access_token === access; } catch { return false; }
  }), regular.access);
  assert.ok(storageKey);

  await page.goto(new URL('/login', frontend).href);
  await field('auth.forgot-link').click();
  await field('auth.forgot-email').fill(email);
  const [sent] = await Promise.all([observe(`${authBase}/recover`, 'POST'), field('auth.forgot-submit').click()]);
  assert.ok(sent.ok());
  assert.equal(new URL(sent.url()).searchParams.get('redirect_to'), resetUrl.href);
  await visible(field('auth.forgot-sent'));

  const link = await getMailLink(mail, resetUrl, authBase, email, oldIds);
  let recovery;
  if (link.origin + link.pathname === `${authBase}/verify`) {
    // Resolve the genuine one-time link with redirects disabled. Validate its
    // destination before opening it in the original browser context.
    const verified = await localFetch(link);
    assert.ok([301, 302, 303, 307, 308].includes(verified.status));
    const location = verified.headers.get('location');
    assert.ok(location);
    const destination = httpUrl(new URL(location, link));
    assert.equal(destination.origin + destination.pathname, resetUrl.href);
    const fragment = new URLSearchParams(destination.hash.slice(1));
    assert.equal(fragment.get('type'), 'recovery');
    recovery = sessionFrom({ access_token: fragment.get('access_token'), refresh_token: fragment.get('refresh_token') });
    await page.goto(destination.href);
  } else {
    const [verified] = await Promise.all([observe(`${authBase}/verify`, 'POST'), page.goto(link.href)]);
    assert.ok(verified.ok());
    recovery = sessionFrom(await verified.json());
  }
  await visible(field('auth.new-password'));
  assert.ok(!new URL(page.url()).hash && !new URL(page.url()).search);
  assert.equal(recovery.claims.sub, regular.claims.sub);
  assert.ok(recovery.claims.session_id !== regular.claims.session_id && recovery.refresh !== regular.refresh);
  const previous = [regular, recovery];
  const baseline = await Promise.all(previous.map(adminStatus));
  for (const result of baseline) {
    assert.equal(result.status, 200);
    assert.equal(result.id, regular.claims.sub);
  }

  const effects = [];
  page.on('response', response => {
    const url = new URL(response.url());
    const endpoint = url.origin + url.pathname;
    const request = response.request();
    const authorization = request.headers().authorization;
    const client = authorization === `Bearer ${regular.access}` ? 'regular' :
      authorization === `Bearer ${recovery.access}` ? 'recovery' : 'other';
    if (endpoint === `${authBase}/user` && request.method() === 'PUT') {
      effects.push({ action: 'update', client, ok: response.ok(), submittedPassword: request.postDataJSON()?.password === newPassword });
    }
    if (endpoint === `${authBase}/logout` && request.method() === 'POST') {
      effects.push({ action: 'logout', client, ok: response.ok(), scope: url.searchParams.get('scope') });
    }
  });
  await field('auth.new-password').fill(newPassword);
  await field('auth.confirm-password').fill(newPassword);
  await field('auth.reset-submit').click();
  await visible(field('auth.reset-done'));

  // Start the backend probes immediately, while both old JWTs are unexpired.
  const serverEvidence = (async () => {
    const unexpired = () => previous.every(session => session.claims.exp * 1000 > Date.now());
    assert.ok(unexpired());
    const statuses = await Promise.all(previous.map(adminStatus));
    const checkedBeforeExpiry = unexpired();
    db = new pg.Client({ connectionString: dbUrl.href, connectionTimeoutMillis: 5000, query_timeout: 5000 });
    await db.connect();
    const { rows: [schema] } = await db.query(`select
      to_regclass('auth.sessions') is not null as auth_sessions,
      to_regclass('public.auth_sessions') is not null as public_sessions,
      to_regclass('public.password_reset_requests') is not null as public_resets`);
    // Public object semantics are unspecified in the supplied source. Report
    // their availability without projecting any fixture rows or secrets.
    process.stderr.write(`Optional fixture objects: public.auth_sessions=${schema.public_sessions}, public.password_reset_requests=${schema.public_resets}\n`);
    assert.ok(schema.auth_sessions);
    const { rowCount } = await db.query(
      'select 1 from auth.sessions where user_id = $1 and id = any($2::uuid[])',
      [regular.claims.sub, previous.map(session => session.claims.session_id)],
    );
    const refreshRejected = await Promise.all(previous.map(async session => {
      const response = await localFetch(`${authBase}/token?grant_type=refresh_token`, {
        method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: session.refresh }),
      });
      const body = await response.json();
      return [400, 401, 403].includes(response.status) &&
        ['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired'].includes(body.error_code ?? body.code) &&
        !body.access_token && !body.refresh_token;
    }));
    assert.ok(checkedBeforeExpiry);
    assert.ok(statuses.every(result => [401, 403].includes(result.status)));
    assert.equal(rowCount, 0);
    assert.ok(refreshRejected.every(Boolean));
  })().then(() => { checks[1].passed = true; }, () => {});

  try {
    assert.deepEqual(effects, [
      { action: 'update', client: 'recovery', ok: true, submittedPassword: true },
      { action: 'logout', client: 'regular', ok: true, scope: 'local' },
      { action: 'logout', client: 'recovery', ok: true, scope: 'local' },
    ]);
    await field('auth.go-to-login').click();
    await visible(page.locator('[data-testid="auth.alert"][data-kind="resetDone"]'));
    const cleared = () => page.evaluate(({ storageKey, tokens }) => {
      return [localStorage, sessionStorage].every(storage => {
        if (storage.getItem(storageKey) !== null || storage.getItem('jg-recovery') !== null) return false;
        return Object.keys(storage).every(key => !tokens.some(token => storage.getItem(key)?.includes(token)));
      });
    }, { storageKey, tokens: previous.flatMap(session => [session.access, session.refresh]) });
    assert.ok(await cleared());
    const guardRequests = [];
    page.on('request', request => {
      if (request.url() === adminMe && request.method() === 'GET') guardRequests.push(true);
    });
    const protectedUrl = new URL('/admin/funcionarios', frontend).href;
    await page.goto(protectedUrl);
    await visible(field('auth.email'));
    assert.equal(new URL(page.url()).pathname, '/login');
    assert.equal(new URL(page.url()).searchParams.get('next'), '/admin/funcionarios');
    await page.reload();
    await visible(field('auth.email'));
    assert.equal(new URL(page.url()).pathname, '/login');
    assert.equal(guardRequests.length, 0);
    assert.ok(await cleared());
    checks[0].passed = true;
  } finally {
    await serverEvidence;
  }
} catch {
  // Suppress exception text because browser and HTTP errors can contain secrets.
} finally {
  const cleanup = await Promise.allSettled([db?.end(), context?.close()]);
  const closed = await Promise.allSettled([browser?.close()]);
  if ([...cleanup, ...closed].some(result => result.status === 'rejected') || checks.some(check => !check.passed)) process.exitCode = 1;
  process.stdout.write(JSON.stringify({ checks }) + '\n');
}
