/*
 * Trusted integration fixture. Integration CI always runs the copy from the base branch.
 * Everything points at a disposable local Supabase started by the job: no production
 * project, no repository secrets. Tests import from './fixture'.
 */
import { Client } from 'pg';

const env = (k: string): string => {
  const v = process.env[k];
  if (!v) throw new Error('Integration fixture missing ' + k + ' (run through .github/workflows/integration-ci.yml)');
  return v;
};

export const it_env = {
  apiUrl: () => env('IT_API_URL'),
  supabaseUrl: () => env('IT_SUPABASE_URL'),
  anonKey: () => env('IT_ANON_KEY'),
  serviceKey: () => env('IT_SERVICE_KEY'),
  dbUrl: () => env('IT_DB_URL'),
  adminEmail: () => env('IT_ADMIN_EMAIL'),
  nonAdminEmail: () => env('IT_NONADMIN_EMAIL'),
  password: () => env('IT_PASSWORD'),
};

/** Password sign-in against local Supabase Auth; returns the access token. */
export async function login(email: string, password = it_env.password()): Promise<string> {
  const r = await fetch(it_env.supabaseUrl() + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: it_env.anonKey(), 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (r.status !== 200) throw new Error('login failed for ' + email + ': HTTP ' + r.status);
  return (await r.json()).access_token;
}

/** Creates a confirmed synthetic user (unique per call when email is omitted). */
export async function createUser(email = 'it-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '@example.test'): Promise<{ id: string; email: string }> {
  const r = await fetch(it_env.supabaseUrl() + '/auth/v1/admin/users', {
    method: 'POST',
    headers: { apikey: it_env.serviceKey(), authorization: 'Bearer ' + it_env.serviceKey(), 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: it_env.password(), email_confirm: true }),
  });
  if (!r.ok) throw new Error('createUser failed: HTTP ' + r.status);
  const u = await r.json();
  return { id: u.id, email };
}

/** HTTP call to the backend built from the PR under test. */
export async function api(method: string, path: string, token?: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(it_env.apiUrl() + path, {
    method,
    headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  return { status: r.status, body: json, text, headers: r.headers };
}

/** Direct SQL as the local postgres superuser, for arranging state and asserting persistence. */
export async function sql<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const c = new Client({ connectionString: it_env.dbUrl() });
  await c.connect();
  try { return (await c.query(text, params)).rows as T[]; } finally { await c.end(); }
}
