// Helpers for UI tests. APP = real app build (backend mocked), FIXTURE = design fixtures build.
export const APP = 'http://127.0.0.1:4310';
export const FIXTURE = 'http://127.0.0.1:4311';

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
};
const preflight = route => route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: cors }).then(() => true) : Promise.resolve(false);

// Answer every backend call the test did not set up explicitly with 503, so nothing leaks to the network.
// Call it first: routes registered later take precedence.
export async function isolateBackend(page) {
  await page.route(/^http:\/\/(supabase|api)\.test\//, async route => {
    if (await preflight(route)) return;
    await route.fulfill({ status: 503, json: { error: 'not mocked in test' }, headers: cors });
  });
}

// Mock a JSON response for one backend path on api.test (or supabase.test with host='supabase'),
// e.g. await mockApi(page, '/admin/me', 200, { email: 'ana@example.com' }).
export async function mockApi(page, pathOrRegex, status, body, host = 'api') {
  const re = typeof pathOrRegex === 'string'
    ? new RegExp(`^http://${host}\\.test${pathOrRegex.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\?|$)`)
    : pathOrRegex;
  await page.route(re, async route => {
    if (await preflight(route)) return;
    await route.fulfill({ status, json: body, headers: cors });
  });
}
