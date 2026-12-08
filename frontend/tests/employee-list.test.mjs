import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { filterEmployees, pageSize } from '../src/app/employee-list-model.ts';

const fixtures = JSON.parse(readFileSync(new URL('../../design/specifications/fixtures.json', import.meta.url)));
const items = fixtures.employees.map(({ name, ...employee }) => ({ ...employee, id: String(employee.id), displayName: name }));
const filters = { q: '', status: '', role: '', pin: '' };

test('orders names in pt-BR and displays eight results on the first page', () => {
  const ordered = filterEmployees(items, filters, false);
  assert.equal(pageSize, 8);
  assert.deepEqual(ordered.slice(0, pageSize).map(item => item.displayName), [
    'Ana Ribeiro', 'Bruno Alves', 'Carlos Menezes', 'Diego Ferreira',
    'Fernanda Rocha', 'Juliana Prado', 'Lucas Barbosa', 'Marta Lima',
  ]);
  assert.equal(ordered.slice(pageSize).length, 4);
  assert.equal(filterEmployees(items, filters, true)[0].displayName, 'Thiago Nunes');
});

test('combines accent-insensitive name, status, cumulative role and PIN filters', () => {
  assert.deepEqual(filterEmployees(items, { q: 'SONIA', status: 'inativos', role: 'operator', pin: 'sem' }, false)
    .map(item => item.displayName), ['Sônia Matos']);
  assert.deepEqual(filterEmployees(items, { ...filters, q: 'Carlos', role: 'stock_manager' }, false)[0].roles,
    ['stock_manager', 'operator']);
  assert.deepEqual(filterEmployees(items, { ...filters, role: 'sem' }, false).map(item => item.displayName), ['Bruno Alves']);
});

test('handles both an empty dataset and a filter with no matches', () => {
  assert.deepEqual(filterEmployees([], filters, false), []);
  assert.deepEqual(filterEmployees(items, { ...filters, q: 'zzz' }, false), []);
});
