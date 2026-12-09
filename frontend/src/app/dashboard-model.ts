import type { EmployeeSummary } from './employee-list-model';

export const terminalStatuses = {
  active: { label: 'Ativo', tone: 'ok' },
  awaiting_activation: { label: 'Aguardando ativação', tone: 'info' },
  revoked: { label: 'Revogado', tone: 'err' },
} as const;

export interface TerminalSummary {
  id: string;
  name: string;
  status: keyof typeof terminalStatuses;
}

export function summarizeDashboard(employees: readonly EmployeeSummary[], terminals: readonly TerminalSummary[]) {
  const active = employees.filter(employee => employee.active);
  const withoutPin = active.filter(employee => !employee.hasPin);
  const withoutRole = active.filter(employee => employee.roles.length === 0);
  const awaitingActivation = terminals.filter(terminal => terminal.status === 'awaiting_activation');
  return {
    activeEmployees: active.length,
    inactiveEmployees: employees.length - active.length,
    activeTerminals: terminals.filter(terminal => terminal.status === 'active').length,
    revokedTerminals: terminals.filter(terminal => terminal.status === 'revoked').length,
    pendingTotal: withoutPin.length + withoutRole.length + awaitingActivation.length,
    withoutPin,
    withoutRole,
    awaitingActivation,
  };
}
