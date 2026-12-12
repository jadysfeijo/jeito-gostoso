import { sql } from './fixture';

describe('DB-STOCK-ENGINE', () => {
  test('[DB-STOCK-ENGINE-AC01] exposes only the guarded stock confirmation RPC and private domain entry points', async () => {
    const functions = await sql<{ name: string; anon: boolean; authenticated: boolean; service_role: boolean }>(`
      select p.proname as name,
        has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated,
        has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where (n.nspname='public' and p.proname='jg_execute_stock_operation')
         or (n.nspname='jg_private' and p.proname like 'stock_%')
    `);
    expect(functions.some(row => row.name === 'jg_execute_stock_operation' && !row.anon && !row.authenticated && row.service_role)).toBe(true);
    expect(functions.filter(row => row.name.startsWith('stock_')).every(row => !row.anon && !row.authenticated)).toBe(true);
  });

  test('[DB-STOCK-ENGINE-AC02] keeps the stock write tables protected and movements append-only', async () => {
    const rows = await sql<{ table_name: string; rls: boolean; insert_allowed: boolean; update_allowed: boolean; delete_allowed: boolean }>(`
      select c.relname as table_name, c.relrowsecurity as rls,
        has_table_privilege('authenticated', c.oid, 'INSERT') as insert_allowed,
        has_table_privilege('authenticated', c.oid, 'UPDATE') as update_allowed,
        has_table_privilege('authenticated', c.oid, 'DELETE') as delete_allowed
      from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=any($1::text[])
    `, [['stock_lots', 'stock_packages', 'stock_movements', 'stock_movement_items']]);
    expect(rows).toHaveLength(4);
    expect(rows.every(row => row.rls && !row.insert_allowed && !row.update_allowed && !row.delete_allowed)).toBe(true);
  });
});
