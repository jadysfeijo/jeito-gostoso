import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { dashboardBrowser, dashboardServer } from './dashboard-browser';
import { api, createUser, login } from './fixture';

const frontend = resolve(__dirname, '../../frontend');

function buildPath(fixture: boolean): string {
  return resolve(frontend, 'dist', fixture ? 'jeito-gostoso-fixture/browser' : 'jeito-gostoso/browser');
}

function runFrontend(command: string, args: string[], timeout: number) {
  try {
    execFileSync(command, args, { cwd: frontend, encoding: 'utf8', timeout });
  } catch (error) {
    const failure = error as Error & { stdout?: string; stderr?: string };
    throw new Error([failure.message, failure.stdout, failure.stderr].filter(Boolean).join('\n'));
  }
}

function ensureBuild(fixture: boolean) {
  const root = buildPath(fixture);
  if (!existsSync(resolve(root, 'index.html'))) {
    const cli = resolve(frontend, 'node_modules/@angular/cli/bin/ng.js');
    if (!existsSync(cli)) {
      runFrontend('npm', ['install', '--include=dev', '--no-package-lock', '--no-audit', '--no-fund'], 240_000);
    }
    runFrontend(process.execPath, [cli, 'build', ...(fixture ? ['--configuration', 'fixture'] : [])], 120_000);
  }
  return root;
}

async function withPage(
  settings: { fixture?: boolean; width?: number; path?: string; setup?: string },
  check: (page: Awaited<ReturnType<typeof dashboardBrowser>>) => Promise<void>,
) {
  const { fixture = true, width = 1440, path = '/admin', setup } = settings;
  const server = await dashboardServer(ensureBuild(fixture), !fixture);
  try {
    const page = await dashboardBrowser(width, setup);
    try {
      await page.navigate(server.url + path);
      await check(page);
    } finally {
      await page.close();
    }
  } finally {
    await server.close();
  }
}

describe('Angular dashboard and shell fixture', () => {
  beforeAll(() => { ensureBuild(true); }, 370_000);

  test('[A02-AC01] shows five pending occurrences and omits the total when empty', async () => {
    await withPage({}, async page => {
      await page.wait("visible(byId('dash.pending-total'))");
      expect(await page.read(`[
        byId('dash.pending-total').dataset.value, byId('dash.pending-total').innerText.trim()
      ]`)).toEqual(['5', '5 ocorrências']);
    });
    await withPage({ path: '/admin?sim=empty' }, async page => {
      await page.wait("visible(byId('dash.first-steps'))");
      expect(await page.read("all('dash.pending-total').length")).toBe(0);
    });
  });

  test('[A02-AC02] renders exactly three ordered pending categories with their counts', async () => {
    await withPage({}, async page => {
      await page.wait("visible(byId('dash.pending'))");
      expect(await page.read("all('dash.pending-item').map(row => [row.dataset.kind, row.dataset.count, visible(row)])"))
        .toEqual([
          ['employee-without-pin', '3', true],
          ['employee-without-role', '1', true],
          ['terminal-pending-activation', '1', true],
        ]);
    });
    await withPage({ path: '/admin?sim=empty' }, async page => {
      await page.wait("visible(byId('dash.first-steps'))");
      expect(await page.read("all('dash.pending-item').length")).toBe(0);
    });
  });

  test('[A02-AC03] excludes an inactive employee without a PIN or role from both pending counts', async () => {
    await withPage({ path: '/admin?sim=inactiveWithoutCredentials' }, async page => {
      await page.wait("visible(byId('dash.pending'))");
      expect(await page.read(`['employee-without-pin', 'employee-without-role'].map(kind => {
        const row = all('dash.pending-item').find(item => item.dataset.kind === kind);
        return [row.dataset.count, row.innerText.includes('Sônia')];
      })`)).toEqual([['3', false], ['1', false]]);
    });
  });

  test('[A02-AC04] opens the employee list with active and PIN-less filters selected', async () => {
    await withPage({}, async page => {
      await page.wait("visible(byId('dash.pending'))");
      await page.read(`all('dash.pending-item').find(row => row.dataset.kind === 'employee-without-pin')
        .querySelector('a').click()`);
      await page.wait("visible(byId('emp-list.count'))");
      expect(await page.read(`[
        location.pathname, byId('emp-list.filter-status').value, byId('emp-list.filter-pin').value,
        byId('emp-list.count').innerText.trim()
      ]`)).toEqual(['/admin/funcionarios', 'ativos', 'sem', '3 resultados de 12']);
      await page.read("byId('emp-list.clear-filters').click()");
      await page.wait("byId('emp-list.count').innerText.trim() === '12 funcionários'");
    });
  });

  test('[A02-AC05] shows employee and terminal status counts on the corresponding cards', async () => {
    await withPage({}, async page => {
      await page.wait("visible(byId('dash.card-terminals'))");
      for (const [card, counts] of [
        ['dash.card-employees', ['10 ativos', '2 inativos']],
        ['dash.card-terminals', ['3 ativos', '1 revogado']],
      ] as const) {
        expect(await page.read(`[...byId('${card}').querySelectorAll('jg-badge')]
          .filter(visible).map(badge => badge.innerText.trim())`)).toEqual(counts);
      }
    });
    await withPage({ path: '/admin?sim=empty' }, async page => {
      await page.wait("visible(byId('dash.first-steps'))");
      expect(await page.read(`['dash.card-employees', 'dash.card-terminals']
        .map(id => byId(id).querySelectorAll('jg-badge').length)`)).toEqual([0, 0]);
    });
  });

  test('[A02-AC06] shows first steps only when both lists are empty', async () => {
    await withPage({ path: '/admin?sim=empty' }, async page => {
      await page.wait("visible(byId('dash.first-steps'))");
      expect(await page.read("all('dash.pending').length")).toBe(0);
    });
    await withPage({}, async page => {
      await page.wait("visible(byId('dash.pending'))");
      expect(await page.read("all('dash.first-steps').length")).toBe(0);
    });
  });

  test('[A02-AC07] hides the sidebar at 390px and closes the mobile drawer with Escape', async () => {
    await withPage({ width: 390 }, async page => {
      await page.wait("visible(byId('shell.menu-toggle'))");
      expect(await page.read(`[innerWidth, visible(byId('shell.sidebar')), byId('shell.drawer').open]`))
        .toEqual([390, false, false]);
      await page.read("byId('shell.menu-toggle').click()");
      await page.wait("byId('shell.drawer').open && visible(byId('shell.drawer'))");
      await page.escape();
      await page.wait("!byId('shell.drawer').open && !visible(byId('shell.drawer'))");
      expect(await page.read("visible(byId('shell.sidebar'))")).toBe(false);
    });
  });

  test('[A02-AC08] toggles the desktop sidebar from 256px to 76px and back', async () => {
    await withPage({}, async page => {
      await page.wait("visible(byId('shell.collapse'))");
      const width = "byId('shell.sidebar').getBoundingClientRect().width";
      expect(await page.read(width)).toBe(256);
      expect(await page.read("visible(byId('shell.menu-toggle'))")).toBe(false);
      await page.read("byId('shell.collapse').click()");
      await page.wait(width + ' === 76');
      expect(await page.read("byId('shell.drawer').open")).toBe(false);
      await page.read("byId('shell.collapse').click()");
      await page.wait(width + ' === 256');
    });
  });

  test('[A02-AC10] keeps the session expiration modal open after Escape and backdrop click', async () => {
    await withPage({ path: '/admin?sim=session-expired' }, async page => {
      const modal = "byId('state.session-expired')";
      await page.wait(`${modal}?.matches(':modal')`);
      await page.escape();
      expect(await page.read(`${modal}.matches(':modal')`)).toBe(true);
      expect(await page.read(`${modal}.getBoundingClientRect().left > 10`)).toBe(true);
      await page.click(10, 10);
      expect(await page.read(`${modal}.matches(':modal')`)).toBe(true);
      expect(await page.read("location.pathname")).toBe('/admin');
    });
  });

  test('[A02-AC11] renders counts again when returning from the empty dashboard', async () => {
    await withPage({ path: '/admin?sim=empty' }, async page => {
      await page.wait("visible(byId('dash.first-steps'))");
      expect(await page.read("all('dash.pending-total').length")).toBe(0);
      await page.read("byId('dash.card-employees').querySelector('a[href=\"/admin/funcionarios\"]').click()");
      await page.wait("location.pathname === '/admin/funcionarios'");
      await page.read("byId('shell.sidebar').querySelector('a[href=\"/admin\"]').click()");
      await page.wait("visible(byId('dash.pending-total'))");
      expect(await page.read("byId('dash.pending-total').dataset.value")).toBe('5');
      expect(await page.read("all('dash.first-steps').length")).toBe(0);
    });
  });
});

test('[A02-AC09] a signed-in user without administrator access sees denial and no sidebar', async () => {
  ensureBuild(false);
  const user = await createUser();
  const token = await login(user.email);
  expect((await api('GET', '/admin/me', token)).status).toBe(403);
  expect((await api('GET', '/admin/me')).status).toBe(401);

  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  // Bootstrap the session with the fixture's real access token. The guard still calls
  // the actual backend via the loopback server. No refresh is needed for this new token.
  const session = JSON.stringify({
    access_token: token, refresh_token: '', expires_at: claims.exp,
    user: { id: user.id, email: user.email, user_metadata: {} },
  });
  await withPage({
    fixture: false,
    setup: `localStorage.setItem('sb-127-auth-token', ${JSON.stringify(session)});`,
  }, async page => {
    await page.wait("visible(byId('state.access-denied'))");
    expect(await page.read(`[location.pathname, all('shell.sidebar').length, all('dash.pending').length]`))
      .toEqual(['/login', 0, 0]);
  });
}, 390_000);
