import { randomUUID } from 'node:crypto';
import { api, createUser, login, sql } from './fixture';

async function createAdministrator() {
  const user = await createUser();
  await sql(`with employee as (
    insert into public.employees (display_name) values ($2) returning id
  ), membership as (
    insert into public.employee_roles (employee_id, role) select id, 'administrator' from employee
  ), granted as (
    insert into public.user_roles (user_id, role) values ($1, 'administrator') returning user_id
  )
  insert into public.admin_employee_links (user_id, employee_id)
    select granted.user_id, employee.id from granted cross join employee`, [user.id, `Login admin ${user.id}`]);
  return user;
}

test('[A01-AC02] Auth rejects the wrong password for an existing administrator', async () => {
  const user = await createAdministrator();
  await expect(login(user.email, randomUUID())).rejects.toThrow(/HTTP 400$/);
  const token = await login(user.email);
  expect((await api('GET', '/admin/me', token)).status).toBe(200);
});

test('[A01-AC05] admin/me requires a bearer and returns the signed-in administrator identity', async () => {
  const user = await createAdministrator();
  expect((await api('GET', '/admin/me')).status).toBe(401);
  const token = await login(user.email);
  const response = await api('GET', '/admin/me', token);
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ id: user.id });
});

test('[A01-AC06] a valid Auth session without administrator membership cannot access the panel API', async () => {
  const user = await createUser();
  const token = await login(user.email);
  const identity = await api('GET', '/auth/me', token);
  expect(identity.status).toBe(200);
  expect(identity.body).toEqual({ id: user.id, isAnonymous: false });

  const profile = await api('GET', '/admin/me', token);
  expect(profile.status).toBe(403);
  expect(profile.body).not.toHaveProperty('id');
  expect((await api('GET', '/admin/employees', token)).status).toBe(403);
});

test('[A01-AC09] the employees destination requires authentication and accepts the administrator session', async () => {
  const user = await createAdministrator();
  expect((await api('GET', '/admin/employees')).status).toBe(401);
  const token = await login(user.email);
  expect((await api('GET', '/admin/employees', token)).status).toBe(200);
});
