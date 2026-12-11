import { test, expect } from '@playwright/test';
import { APP, FIXTURE, isolateBackend, mockApi } from './helpers.mjs';

const code = '4d1102be'.repeat(8);
const names = ['Carlos Menezes', 'Diego Ferreira', 'Fernanda Rocha', 'Juliana Prado', 'Lucas Barbosa', 'Marta Lima', 'Rafael Souza'];
const employees = names.map((displayName, index) => ({ id: String(index + 1), displayName, active: true, roles: ['operator'], hasPin: !['Juliana Prado', 'Rafael Souza'].includes(displayName) }));

async function fixtureT02(page) {
  await page.goto(FIXTURE + '/terminal');
  await page.getByTestId('t01.type-code').click();
  await page.getByTestId('t01.code').fill(code);
  await page.getByTestId('t01.activate').click();
  await page.getByTestId('t01.continue').click();
  await expect(page.getByTestId('t04.home')).toBeVisible();
  await page.getByTestId('t04.reference-check').click();
  await expect(page.getByTestId('t02.screen')).toHaveAttribute('data-state', 'ready');
}

async function appT02(page, status = 200, body = { items: employees }) {
  await isolateBackend(page);
  await mockApi(page, '/terminal/me', 200, { name: 'Câmara fria' });
  await mockApi(page, '/terminal/employees', status, body);
  await page.addInitScript(() => localStorage.setItem('jg-terminal-name', 'Câmara fria'));
  await page.goto(APP + '/terminal');
  await expect(page.getByTestId('t04.home')).toBeVisible();
  await page.getByTestId('t04.reference-check').click();
}

test('[T02-AC01] terminal ativado abre a identificação sem login', async ({ page }) => {
  await fixtureT02(page);
  await expect(page.getByTestId('t02.screen')).toBeVisible();
  await expect(page.getByText('e-mail')).toHaveCount(0);
  await expect(page.getByText('senha')).toHaveCount(0);
});

test('[T02-AC02] lista os sete operadores ativos em ordem alfabética', async ({ page }) => {
  await fixtureT02(page);
  await expect(page.getByTestId('t02.employee').locator('strong')).toHaveText(names);
});

test('[T02-AC03] exclui inativos e pessoas sem perfil Operador inclusive pela busca', async ({ page }) => {
  await fixtureT02(page);
  for (const name of ['Thiago Nunes', 'Sônia Matos', 'Ana Ribeiro', 'Patrícia Gomes', 'Bruno Alves']) await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  await page.getByTestId('t02.search').fill('sonia');
  await expect(page.getByTestId('t02.employee')).toHaveCount(0);
});

test('[T02-AC04] seleção habilita continuar e mostra o nome', async ({ page }) => {
  await fixtureT02(page);
  await expect(page.getByTestId('t02.continue')).toBeDisabled();
  await page.getByTestId('t02.employee').filter({ hasText: 'Marta Lima' }).click();
  await expect(page.getByTestId('t02.continue')).toBeEnabled();
  await expect(page.getByTestId('t02.selected-name')).toHaveText('Marta Lima');
});

test('[T02-AC05] funcionário sem PIN mostra aviso e não seleciona', async ({ page }) => {
  await fixtureT02(page);
  const juliana = page.getByTestId('t02.employee').filter({ hasText: 'Juliana Prado' });
  await expect(juliana).toHaveAttribute('data-pin', 'false');
  await juliana.click();
  await expect(page.getByTestId('t02.notice')).toContainText('Juliana Prado');
  await expect(page.getByTestId('t02.continue')).toBeDisabled();
});

test('[T02-AC06] tocar novamente desfaz e outro funcionário troca a seleção', async ({ page }) => {
  await fixtureT02(page);
  await page.getByTestId('t02.employee').filter({ hasText: 'Marta Lima' }).click();
  await page.getByTestId('t02.employee').filter({ hasText: 'Marta Lima' }).click();
  await expect(page.getByTestId('t02.continue')).toBeDisabled();
  await page.getByTestId('t02.employee').filter({ hasText: 'Carlos Menezes' }).click();
  await expect(page.getByTestId('t02.selected-name')).toHaveText('Carlos Menezes');
});

test('[T02-AC07] busca fer filtra dois nomes e sonia fica sem resultados', async ({ page }) => {
  await fixtureT02(page);
  await page.getByTestId('t02.search').fill('fer');
  await expect(page.getByTestId('t02.employee')).toHaveCount(2);
  await expect(page.getByTestId('t02.employee').locator('strong')).toHaveText(['Diego Ferreira', 'Fernanda Rocha']);
  await page.getByTestId('t02.search').fill('sonia');
  await expect(page.getByTestId('t02.no-results')).toBeVisible();
});

test('[T02-AC08] omite busca com seis ou menos elegíveis', async ({ page }) => {
  await appT02(page, 200, { items: employees.slice(0, 6) });
  await expect(page.getByTestId('t02.search')).toHaveCount(0);
});

test('[T02-AC09] distingue indisponibilidade de falha de rede e permite retry', async ({ page }) => {
  await appT02(page, 503, {});
  await expect(page.getByTestId('t02.error')).toHaveAttribute('data-kind', 'unavailable');
  await page.unroute('http://api.test/terminal/employees');
  await mockApi(page, '/terminal/employees', 200, { items: employees });
  await page.getByTestId('t02.retry').click();
  await expect(page.getByTestId('t02.screen')).toHaveAttribute('data-state', 'ready');

  await appT02(page, 200, { items: employees });
  await page.unroute('http://api.test/terminal/employees');
  await page.route('http://api.test/terminal/employees', route => route.abort());
  await page.reload();
  await expect(page.getByTestId('t04.home')).toBeVisible();
  await page.getByTestId('t04.reference-check').click();
  await expect(page.getByTestId('t02.error')).toHaveAttribute('data-kind', 'network');
  await expect(page.getByTestId('term.connection')).toHaveAttribute('data-online', 'false');
});

test('[T02-AC10] coleção sem elegíveis mostra vazio sem barra inferior', async ({ page }) => {
  await appT02(page, 200, { items: [] });
  await expect(page.getByTestId('t02.empty')).toBeVisible();
  await expect(page.getByTestId('t02.selected-bar')).toHaveCount(0);
});

test('[T02-AC11] selecionar não chama autorização nem grava armazenamento', async ({ page }) => {
  await appT02(page);
  const requests = [];
  page.on('request', request => requests.push(request));
  await page.getByTestId('t02.employee').filter({ hasText: 'Marta Lima' }).click();
  const stored = await page.evaluate(() => [...Object.values(localStorage), ...Object.values(sessionStorage)]);
  expect(requests.filter(request => /authorize|operation|confirm/i.test(request.url()))).toHaveLength(0);
  expect(stored.join(' ')).not.toContain('Marta Lima');
});

test('[T02-AC12] continuar mostra T03 e cancelar limpa a seleção', async ({ page }) => {
  await fixtureT02(page);
  await page.getByTestId('t02.employee').filter({ hasText: 'Marta Lima' }).click();
  await page.getByTestId('t02.continue').click();
  await expect(page.getByTestId('t03.screen')).toBeVisible();
  await expect(page.getByTestId('t03.employee')).toContainText('Marta Lima');
  await page.getByTestId('t03.cancel').click();
  await expect(page.getByTestId('t02.continue')).toBeDisabled();
  await expect(page.getByTestId('t02.selected-name')).toHaveCount(0);
});

test('[T02-AC13] em 390px usa duas colunas, cartões altos e continuar em largura total', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixtureT02(page);
  const metrics = await page.getByTestId('t02.employee').evaluateAll(cards => ({ heights: cards.map(card => card.getBoundingClientRect().height), columns: new Set(cards.map(card => Math.round(card.getBoundingClientRect().left)).values()).size, buttonWidth: document.querySelector('[data-testid="t02.continue"]').getBoundingClientRect().width, viewport: document.documentElement.scrollWidth }));
  expect(metrics.columns).toBe(2);
  expect(Math.min(...metrics.heights)).toBeGreaterThanOrEqual(120);
  expect(metrics.buttonWidth).toBeGreaterThanOrEqual(350);
  expect(metrics.viewport).toBeLessThanOrEqual(390);
});
