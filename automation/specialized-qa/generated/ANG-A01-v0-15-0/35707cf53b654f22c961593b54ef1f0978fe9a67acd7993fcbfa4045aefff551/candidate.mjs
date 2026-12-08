import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import pg from 'pg';

const env = process.env;
const panelSelector = 'jg-shell, [data-testid="nav.painel"]';
const timeout = 30_000;

async function functionPrivileges(db) {
  // Compare every grant by its fields independently of PostgreSQL ACL entry order.
  const { rows } = await db.query(`
    SELECT p.proacl IS NULL AS uses_default_acl,
           ARRAY(
             SELECT ROW(a.grantee, a.grantor, a.privilege_type, a.is_grantable)::text
             FROM aclexplode(p.proacl) AS a
             ORDER BY a.grantee, a.grantor, a.privilege_type, a.is_grantable
           ) AS acl,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') AS can_execute,
           EXISTS (
             SELECT 1 FROM aclexplode(p.proacl) AS grant_entry
             WHERE grant_entry.grantee = 'authenticated'::regrole
               AND grant_entry.grantor = p.proowner
               AND grant_entry.privilege_type = 'EXECUTE'
               AND NOT grant_entry.is_grantable
           ) AS baseline_grant
    FROM pg_proc AS p
    WHERE p.oid = 'public.jg_is_admin()'::regprocedure
  `);
  assert.equal(rows.length, 1);
  return rows[0];
}

async function testUnavailable() {
  const frontend = env.QA_FRONTEND_URL;
  const api = env.QA_API_URL;
  const supabase = env.QA_SUPABASE_URL;
  assert.equal(frontend, 'http://qa-frontend:4200');
  assert.equal(api, 'http://qa-backend:3000');
  assert.equal(supabase, 'http://qa-supabase:8000');
  const dbUrl = new URL(env.QA_DB_URL);
  assert.ok(dbUrl.protocol === 'postgresql:' && dbUrl.host === 'qa-db:5432' &&
    dbUrl.pathname === '/postgres' && !dbUrl.search && !dbUrl.hash);
  assert.ok(env.QA_ADMIN_EMAIL && env.QA_PASSWORD);

  const origins = new Set([frontend, api, supabase]);
  const loginUrl = `${frontend}/login`;
  const passwordUrl = `${supabase}/auth/v1/token?grant_type=password`;
  const adminUrl = `${api}/admin/me`;
  const db = new pg.Client({ connectionString: env.QA_DB_URL, connectionTimeoutMillis: 10_000, statement_timeout: 10_000 });
  db.on('error', () => {});
  let browser;
  let context;
  let originalPrivileges;
  try {
    await db.connect();
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], timeout });
    context = await browser.newContext({ serviceWorkers: 'block' });
    context.setDefaultTimeout(timeout);
    await context.route('**/*', route => origins.has(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    const page = await context.newPage();
    const documentResponse = await page.goto(loginUrl);
    assert.equal(documentResponse?.status(), 200);
    await page.getByTestId('auth.email').fill(env.QA_ADMIN_EMAIL);
    await page.getByTestId('auth.password').fill(env.QA_PASSWORD);
    assert.equal(page.url(), loginUrl);
    assert.equal(await page.getByTestId('auth.alert').count(), 0);
    assert.equal(await page.locator(panelSelector).count(), 0);

    const baseline = await functionPrivileges(db);
    assert.ok(baseline.can_execute && baseline.baseline_grant);
    originalPrivileges = baseline;
    // This standalone statement commits before the browser submits the form.
    await db.query('REVOKE EXECUTE ON FUNCTION public.jg_is_admin() FROM authenticated');
    assert.equal((await functionPrivileges(db)).can_execute, false);

    let leftLogin = false;
    page.on('framenavigated', frame => {
      if (frame === page.mainFrame() && frame.url() !== loginUrl) leftLogin = true;
    });
    const readPanelObservation = await page.evaluateHandle(selector => {
      let seen = Boolean(document.querySelector(selector));
      const inspect = records => {
        for (const record of records) {
          if (record.type === 'attributes' &&
              (record.oldValue === 'nav.painel' || record.target.matches(selector))) seen = true;
          for (const node of [...record.addedNodes, ...record.removedNodes]) {
            if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) seen = true;
          }
        }
      };
      const observer = new MutationObserver(inspect);
      observer.observe(document, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ['data-testid'], attributeOldValue: true,
      });
      return () => {
        inspect(observer.takeRecords());
        return seen || Boolean(document.querySelector(selector));
      };
    }, panelSelector);

    const submit = page.getByTestId('auth.submit');
    const [signIn, admin] = await Promise.all([
      page.waitForResponse(response => response.url() === passwordUrl && response.request().method() === 'POST'),
      page.waitForResponse(response => response.url() === adminUrl && response.request().method() === 'GET'),
      submit.click(),
    ]);
    assert.equal(signIn.status(), 200);
    const session = await signIn.json();
    assert.ok(session.user?.email === env.QA_ADMIN_EMAIL);
    assert.ok(typeof session.access_token === 'string' && session.access_token.length > 0);
    assert.ok((await admin.request().headerValue('authorization')) === `Bearer ${session.access_token}`);
    assert.equal(admin.status(), 503);
    const failure = await admin.json();
    assert.equal(failure.statusCode, 503);
    assert.equal(failure.message, 'Authorization check unavailable');

    const unavailable = page.locator('[data-testid="auth.alert"][data-kind="unavailable"]');
    await unavailable.waitFor({ state: 'visible' });
    await page.locator('[data-testid="auth.submit"][aria-busy="false"]').waitFor({ state: 'visible' });
    // Observe beyond the 450 ms delay used by the successful login branch.
    await new Promise(resolve => setTimeout(resolve, 600));
    assert.ok(await unavailable.isVisible());
    assert.equal(page.url(), loginUrl);
    assert.equal(await page.locator(panelSelector).count(), 0);
    assert.equal(await readPanelObservation.evaluate(read => read()), false);
    assert.equal(leftLogin, false);
  } finally {
    try {
      if (originalPrivileges) {
        await db.query('GRANT EXECUTE ON FUNCTION public.jg_is_admin() TO authenticated');
        assert.deepEqual(await functionPrivileges(db), originalPrivileges);
      }
    } finally {
      try {
        await db.end();
      } finally {
        try {
          await context?.close();
        } finally {
          await browser?.close();
        }
      }
    }
  }
}

let passed = false;
try {
  await testUnavailable();
  passed = true;
} catch {
  process.exitCode = 1;
}
process.stdout.write(JSON.stringify({ checks: [{ criterion_id: 'A01-AC07', index: 0, passed }] }) + '\n');
