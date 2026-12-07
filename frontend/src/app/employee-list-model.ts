export const roleLabels = {
  administrator: 'Administrador',
  stock_manager: 'Gestor de estoque',
  operator: 'Operador',
} as const;
export type EmployeeRole = keyof typeof roleLabels;
export interface EmployeeSummary {
  id: string;
  displayName: string;
  active: boolean;
  roles: readonly EmployeeRole[];
  hasPin: boolean;
}

export const pageSize = 8;
const collator = new Intl.Collator('pt-BR');
const normalizeName = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');

export function filterEmployees(
  items: readonly EmployeeSummary[],
  filters: { q: string; status: string; role: string; pin: string },
  descending: boolean,
): EmployeeSummary[] {
  const query = normalizeName(filters.q.trim());
  return items.filter(item =>
    normalizeName(item.displayName).includes(query) &&
    (!filters.status || item.active === (filters.status === 'ativos')) &&
    (!filters.pin || item.hasPin === (filters.pin === 'com')) &&
    (!filters.role || (filters.role === 'sem' ? item.roles.length === 0 : item.roles.some(role => role === filters.role))),
  ).sort((a, b) => {
    const byName = collator.compare(a.displayName, b.displayName);
    return (descending ? -byName : byName) || collator.compare(a.id, b.id);
  });
}
