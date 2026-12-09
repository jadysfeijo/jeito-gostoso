import { createUser, sql } from './fixture';

export async function createAdministrator() {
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
