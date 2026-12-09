import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeDashboard } from '../src/app/dashboard-model.ts';
import { filterEmployees } from '../src/app/employee-list-model.ts';
import { fixtures } from '../src/app/fixtures.ts';

const employees = fixtures.employees.map(({ id, name, active, hasPin, roles }) => ({
  id: String(id), displayName: name, active, hasPin, roles,
}));
const terminals = fixtures.terminals.map(({ key, name, status }) => ({
  id: String(key), name, status: status === 'pending' ? 'awaiting_activation' : status,
}));

test('[A02-AC01] [A02-AC02] totals include each pending occurrence', () => {
  const result = summarizeDashboard(employees, terminals);
  assert.equal(result.pendingTotal, 5);
  assert.deepEqual(
    [result.withoutPin.length, result.withoutRole.length, result.awaitingActivation.length],
    [3, 1, 1],
  );
});

test('[A02-AC03] excludes inactive employees without PIN or role', () => {
  const inactive = { id: 'inactive', displayName: 'Inativo', active: false, hasPin: false, roles: [] };
  const result = summarizeDashboard([...employees, inactive], terminals);
  assert.deepEqual(result.withoutPin.map(row => row.displayName), ['Juliana Prado', 'Rafael Souza', 'Bruno Alves']);
  assert.deepEqual(result.withoutRole.map(row => row.displayName), ['Bruno Alves']);
});

test('[A02-AC04] the employee filters yield the same people as the pending count', () => {
  const matches = filterEmployees(employees, { q: '', status: 'ativos', pin: 'sem', role: '' }, false);
  assert.equal(employees.length, 12);
  assert.equal(matches.length, 3);
  assert.deepEqual(new Set(matches), new Set(summarizeDashboard(employees, terminals).withoutPin));
});

test('[A02-AC05] counts employee and terminal statuses independently', () => {
  const { activeEmployees, inactiveEmployees, activeTerminals, revokedTerminals } = summarizeDashboard(employees, terminals);
  assert.deepEqual({ activeEmployees, inactiveEmployees, activeTerminals, revokedTerminals }, {
    activeEmployees: 10, inactiveEmployees: 2, activeTerminals: 3, revokedTerminals: 1,
  });
});

test('[A02-AC06] [A02-AC11] recomputes counts for empty and changed datasets', () => {
  const empty = summarizeDashboard([], []);
  assert.deepEqual(empty, {
    activeEmployees: 0, inactiveEmployees: 0, activeTerminals: 0, revokedTerminals: 0,
    pendingTotal: 0, withoutPin: [], withoutRole: [], awaitingActivation: [],
  });
  const result = summarizeDashboard([{ ...employees[0], hasPin: false, roles: [] }], [terminals[3], terminals[4]]);
  assert.equal(result.activeEmployees, 1);
  assert.equal(result.inactiveEmployees, 0);
  assert.equal(result.activeTerminals, 0);
  assert.equal(result.revokedTerminals, 1);
  assert.equal(result.pendingTotal, 3);
});
