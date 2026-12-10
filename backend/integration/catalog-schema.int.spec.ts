import { sql } from './fixture';

const tableNames = [
  'product_categories', 'brands', 'products',
  'product_presentations', 'presentation_barcodes',
];

describe('DB-CAT-SCHEMA', () => {
  test('[DB-CAT-SCHEMA-AC01] creates the catalog tables with RLS enabled', async () => {
    const rows = await sql<{ name: string; rls: boolean }>(`
      select c.relname as name, c.relrowsecurity as rls
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname = any($1::text[])
    `, [tableNames]);
    expect(rows).toHaveLength(tableNames.length);
    expect(rows.every((row) => row.rls)).toBe(true);
  });

  test('[DB-CAT-SCHEMA-AC02] rejects malformed unit and pack presentations', async () => {
    const [product] = await sql<{ id: string }>(`
      insert into public.products(name, base_unit, control_mode, storage_type)
      values ('Cat schema ${Date.now()}', 'g', 'bulk', 'dry') returning id
    `);
    const [unit] = await sql<{ id: string }>(`
      insert into public.product_presentations(product_id, description, kind, default_content)
      values ($1, 'unit', 'unit', 1) returning id
    `, [product.id]);

    await expect(sql(`
      insert into public.product_presentations(product_id, description, kind, contained_quantity)
      values ($1, 'invalid unit', 'unit', 2)
    `, [product.id])).rejects.toMatchObject({ code: '23514' });

    await expect(sql(`
      insert into public.product_presentations(product_id, description, kind, contained_presentation_id, contained_quantity)
      values ($1, 'invalid pack', 'pack', $2, 1)
    `, [product.id, unit.id])).rejects.toMatchObject({ code: '23514' });
  });

  test('[DB-CAT-SCHEMA-AC03] only permits a pack to contain a unit of the same product', async () => {
    const products = await sql<{ id: string }>(`
      insert into public.products(name, base_unit, control_mode, storage_type)
      values ('Cat schema A ${Date.now()}', 'un', 'package', 'dry'),
             ('Cat schema B ${Date.now()}', 'un', 'package', 'dry') returning id
    `);
    const [unit] = await sql<{ id: string }>(`
      insert into public.product_presentations(product_id, description, kind, default_content)
      values ($1, 'unit', 'unit', 1) returning id
    `, [products[0].id]);

    await expect(sql(`
      insert into public.product_presentations(product_id, description, kind, contained_presentation_id, contained_quantity)
      values ($1, 'cross product pack', 'pack', $2, 2)
    `, [products[1].id, unit.id])).rejects.toThrow();

    const [pack] = await sql<{ id: string }>(`
      insert into public.product_presentations(product_id, description, kind, contained_presentation_id, contained_quantity)
      values ($1, 'valid pack', 'pack', $2, 2) returning id
    `, [products[0].id, unit.id]);
    await expect(sql(`
      update public.product_presentations
         set product_id = $1
       where id = $2
    `, [products[1].id, unit.id])).rejects.toThrow();
    expect(await sql<{ id: string }>(`
      select id from public.product_presentations where id = $1 and contained_presentation_id = $2
    `, [pack.id, unit.id])).toHaveLength(1);
  });

  test('[DB-CAT-SCHEMA-AC04] enforces active uniqueness for names and barcode codes, allowing inactive reuse', async () => {
    const suffix = Date.now();
    const [category] = await sql<{ id: string }>(`
      insert into public.product_categories(name) values ($1) returning id
    `, [`Água ${suffix}`]);
    await expect(sql(`insert into public.product_categories(name) values ($1)`, [`agua ${suffix}`]))
      .rejects.toMatchObject({ code: '23505' });
    await sql(`update public.product_categories set active = false where id = $1`, [category.id]);
    await sql(`insert into public.product_categories(name) values ($1)`, [`agua ${suffix}`]);

    const [product] = await sql<{ id: string }>(`
      insert into public.products(name, base_unit, control_mode, storage_type)
      values ($1, 'un', 'package', 'dry') returning id
    `, [`Barcode product ${suffix}`]);
    const [unit] = await sql<{ id: string }>(`
      insert into public.product_presentations(product_id, description, kind, default_content)
      values ($1, 'unit', 'unit', 1) returning id
    `, [product.id]);
    await sql(`insert into public.presentation_barcodes(presentation_id, code, symbology) values ($1, 'X-${suffix}', 'other')`, [unit.id]);
    await expect(sql(`insert into public.presentation_barcodes(presentation_id, code, symbology) values ($1, 'X-${suffix}', 'other')`, [unit.id]))
      .rejects.toMatchObject({ code: '23505' });
  });

  test('[DB-CAT-SCHEMA-AC05] denies direct client writes and anonymous function execution', async () => {
    const checks = await sql<{
      table_name: string;
      insert_allowed: boolean;
      update_allowed: boolean;
      service_insert_allowed: boolean;
      service_update_allowed: boolean;
    }>(`
      select table_name,
        has_table_privilege('authenticated', table_schema || '.' || table_name, 'INSERT') as insert_allowed,
        has_table_privilege('authenticated', table_schema || '.' || table_name, 'UPDATE') as update_allowed,
        has_table_privilege('service_role', table_schema || '.' || table_name, 'INSERT') as service_insert_allowed,
        has_table_privilege('service_role', table_schema || '.' || table_name, 'UPDATE') as service_update_allowed
        from information_schema.tables
       where table_schema = 'public' and table_name = any($1::text[])
    `, [tableNames]);
    expect(checks).toHaveLength(tableNames.length);
    expect(checks.every((row) => !row.insert_allowed && !row.update_allowed)).toBe(true);
    expect(checks.every((row) => !row.service_insert_allowed && !row.service_update_allowed)).toBe(true);
    const functions = await sql<{ name: string; allowed: boolean }>(`
      select p.proname as name, has_function_privilege('anon', p.oid, 'EXECUTE') as allowed
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname like 'jg_catalog_%'
    `);
    expect(functions.length).toBeGreaterThanOrEqual(2);
    expect(functions.every((row) => !row.allowed)).toBe(true);
  });
});
