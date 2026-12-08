// Trusted fixture smoke, always executed: proves the PR backend talks to the local Supabase.
import { api, it_env, login } from './fixture';

describe('[CI-SMOKE] local Supabase fixture', () => {
  it('backend health responds', async () => {
    expect((await api('GET', '/health')).status).toBe(200);
  });
  it('admin/me: admin 200, non-admin 403, anonymous 401', async () => {
    expect((await api('GET', '/admin/me', await login(it_env.adminEmail()))).status).toBe(200);
    expect((await api('GET', '/admin/me', await login(it_env.nonAdminEmail()))).status).toBe(403);
    expect((await api('GET', '/admin/me')).status).toBe(401);
  });
});
