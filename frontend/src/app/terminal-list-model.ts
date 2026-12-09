export type TerminalStatus = 'awaiting_activation' | 'active' | 'revoked';

export interface TerminalSummary {
  id: string;
  name: string;
  status: TerminalStatus;
}

export const terminalStatusLabels: Record<TerminalStatus, string> = {
  awaiting_activation: 'Aguardando ativação',
  active: 'Ativo',
  revoked: 'Revogado',
};

const statusOrder: Record<TerminalStatus, number> = {
  awaiting_activation: 0,
  active: 1,
  revoked: 2,
};
const collator = new Intl.Collator('pt-BR');

export function filterTerminals(items: readonly TerminalSummary[], query: string, status: string): TerminalSummary[] {
  const normalized = query.trim().normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
  return items.filter(item => {
    const name = item.name.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
    return (!normalized || name.includes(normalized)) && (!status || item.status === status);
  }).sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || collator.compare(a.name, b.name) || collator.compare(a.id, b.id));
}
