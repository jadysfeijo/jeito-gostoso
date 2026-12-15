import { randomUUID } from 'node:crypto';
import { sql } from './fixture';

const tables = ['withdrawal_destinations', 'stock_lots', 'stock_packages', 'stock_movements', 'stock_movement_items'];

describe('DB-STOCK-SCHEMA', () => {
  test('[DB-STOCK-SCHEMA-AC01] creates all stock tables with RLS and no client writes', async () => {
    const rows = await sql<{ name: string; role_name: string; rls: boolean; insert_allowed: boolean; update_allowed: boolean; delete_allowed: boolean }>(`
      select c.relname as name, roles.role_name, c.relrowsecurity as rls,
        has_table_privilege(roles.role_name, c.oid, 'INSERT') as insert_allowed,
        has_table_privilege(roles.role_name, c.oid, 'UPDATE') as update_allowed,
        has_table_privilege(roles.role_name, c.oid, 'DELETE') as delete_allowed
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      cross join (values ('anon'::name), ('authenticated'::name)) as roles(role_name)
      where n.nspname = 'public' and c.relname = any($1::text[])
    `, [tables]);
    expect(rows).toHaveLength(tables.length * 2);
    expect(rows.every((row) => row.rls && !row.insert_allowed && !row.update_allowed && !row.delete_allowed)).toBe(true);
  });

  test('[DB-STOCK-SCHEMA-AC02] creates sequential JG package codes and append-only movement guards', async () => {
    const [sequence] = await sql<{ last_value: string; is_called: boolean }>(
      `select last_value::text, is_called from public.stock_package_code_seq`,
    );
    const [product] = await sql<{ id: string }>(`insert into products(name, base_unit, control_mode, storage_type) values ($1, 'un', 'package', 'dry') returning id`, [`Stock code ${randomUUID()}`]);
    const [location] = await sql<{ id: string }>(`insert into storage_locations(name, storage_type) values ($1, 'dry') returning id`, [`Stock code location ${randomUUID()}`]);
    const [employee] = await sql<{ id: string }>(`insert into employees(display_name) values ($1) returning id`, [`Stock code employee ${randomUUID()}`]);
    const packages = await sql<{ code: string }>(`with inserted as (
        insert into stock_packages(product_id, location_id, quantity, received_by_employee)
        values ($1, $2, 1, $3), ($1, $2, 1, $3)
        returning code
      ) select code from inserted order by code`, [product.id, location.id, employee.id]);
    const first = BigInt(sequence.last_value) + (sequence.is_called ? 1n : 0n);
    expect(packages).toEqual([
      { code: `JG-${first.toString().padStart(6, '0')}` },
      { code: `JG-${(first + 1n).toString().padStart(6, '0')}` },
    ]);
    const triggers = await sql<{ table_name: string }>(`
      select c.relname as table_name
      from pg_trigger t join pg_class c on c.oid = t.tgrelid
      where t.tgname in ('stock_movements_append_only', 'stock_movement_items_append_only')
    `);
    expect(triggers.map((row) => row.table_name).sort()).toEqual(['stock_movement_items', 'stock_movements']);
  });

  test('[DB-STOCK-SCHEMA-AC03] enforces bulk/package mode and quantities', async () => {
    const [bulk] = await sql<{ id: string }>(`insert into products(name, base_unit, control_mode, storage_type) values ($1, 'g', 'bulk', 'dry') returning id`, [`Stock bulk ${randomUUID()}`]);
    const [packageProduct] = await sql<{ id: string }>(`insert into products(name, base_unit, control_mode, storage_type) values ($1, 'un', 'package', 'dry') returning id`, [`Stock package ${randomUUID()}`]);
    const [location] = await sql<{ id: string }>(`insert into storage_locations(name, storage_type) values ($1, 'dry') returning id`, [`Stock location ${randomUUID()}`]);
    const [employee] = await sql<{ id: string }>(`insert into employees(display_name) values ($1) returning id`, [`Stock employee ${randomUUID()}`]);
    await sql(`insert into stock_lots(product_id, location_id, quantity) values ($1, $2, 0)`, [bulk.id, location.id]);
    await expect(sql(`insert into stock_lots(product_id, location_id, quantity) values ($1, $2, -1)`, [bulk.id, location.id])).rejects.toMatchObject({ code: '23514' });
    await expect(sql(`insert into stock_lots(product_id, location_id, quantity) values ($1, $2, 1)`, [packageProduct.id, location.id])).rejects.toThrow();
    await expect(sql(`insert into stock_packages(product_id, location_id, quantity, received_by_employee) values ($1, $2, 0, $3)`, [packageProduct.id, location.id, employee.id])).rejects.toMatchObject({ code: '23514' });
    await expect(sql(`insert into stock_packages(product_id, location_id, quantity, received_by_employee) values ($1, $2, 1, $3)`, [bulk.id, location.id, employee.id])).rejects.toThrow();
  });

  test('[DB-STOCK-SCHEMA-AC04] enforces null-safe lot uniqueness and requested = applied + shortfall', async () => {
    const [product] = await sql<{ id: string }>(`insert into products(name, base_unit, control_mode, storage_type) values ($1, 'g', 'bulk', 'dry') returning id`, [`Stock unique ${randomUUID()}`]);
    const [location] = await sql<{ id: string }>(`insert into storage_locations(name, storage_type) values ($1, 'dry') returning id`, [`Stock unique location ${randomUUID()}`]);
    await sql(`insert into stock_lots(product_id, location_id, quantity) values ($1, $2, 1)`, [product.id, location.id]);
    await expect(sql(`insert into stock_lots(product_id, location_id, quantity) values ($1, $2, 2)`, [product.id, location.id])).rejects.toMatchObject({ code: '23505' });
    await expect(sql(`insert into stock_movement_items(movement_id, product_id, requested_quantity, applied_quantity, shortfall_quantity) values ($1, $2, 3, 1, 1)`, [randomUUID(), product.id])).rejects.toMatchObject({ code: '23514' });
  });

  test('[DB-STOCK-SCHEMA-AC05] denies anonymous execution and direct movement mutation privileges', async () => {
    const privileges = await sql<{ table_name: string; role_name: string; update_allowed: boolean; delete_allowed: boolean }>(`
      select table_name, grantee as role_name,
        has_table_privilege(grantee, table_schema || '.' || table_name, 'UPDATE') as update_allowed,
        has_table_privilege(grantee, table_schema || '.' || table_name, 'DELETE') as delete_allowed
      from information_schema.table_privileges
      where table_schema = 'public' and table_name in ('stock_movements', 'stock_movement_items')
        and grantee in ('anon', 'authenticated')
    `);
    expect(privileges.every((row) => !row.update_allowed && !row.delete_allowed)).toBe(true);
    const functions = await sql<{ allowed: boolean }>(`
      select has_function_privilege('anon', p.oid, 'EXECUTE') as allowed
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'jg_stock_%'
    `);
    expect(functions.length).toBeGreaterThanOrEqual(2);
    expect(functions.every((row) => !row.allowed)).toBe(true);
  });
});
