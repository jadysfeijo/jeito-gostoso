export type MovementKind = 'receipt' | 'withdrawal' | 'transfer' | 'discard' | 'adjust_in' | 'adjust_out';
export interface MovementItem {
  productId: string; requested: number; applied: number; shortfall: number;
  from?: number; to?: number; packageCode?: string; presentation?: string;
  expiry?: string; valueCents?: number;
}
export interface Movement {
  id: string; kind: MovementKind; at: string; employeeId: number; employee: string;
  terminal: string; destinationId?: number; destination?: string; reason?: string; note?: string;
  items: MovementItem[];
}

const item = (productId: string, requested: number, applied = requested, extra: Partial<MovementItem> = {}): MovementItem =>
  ({ productId, requested, applied, shortfall: requested - applied, presentation: 'Unidade', ...extra });

export const movementLocations = [
  { id: 1, name: 'Câmara fria', active: true }, { id: 2, name: 'Freezer 1', active: true },
  { id: 3, name: 'Freezer 2', active: true }, { id: 4, name: 'Estoque seco', active: true },
  { id: 5, name: 'Prateleira da cozinha', active: true }, { id: 6, name: 'Depósito antigo', active: false },
];
export const movementDestinations = [
  { id: 1, name: 'Cozinha', active: true }, { id: 2, name: 'Produção', active: true },
  { id: 3, name: 'Buffet do dia', active: true }, { id: 4, name: 'Delivery', active: true },
  { id: 5, name: 'Eventos', active: false },
];

export const fixtureMovements: Movement[] = [
  { id: '1001', kind: 'receipt', at: '2026-12-09T09:05', employeeId: 6, employee: 'Marta Lima', terminal: 'Terminal 3', items: [item('5', 2000, 2000, { packageCode: 'JG-000120', to: 2 }), item('5', 1850, 1850, { packageCode: 'JG-000121', to: 2 }), item('1', 5400, 5400, { to: 4 })] },
  { id: '1002', kind: 'receipt', at: '2026-12-09T11:30', employeeId: 2, employee: 'Carlos Menezes', terminal: 'Terminal 4', items: [item('4', 1185, 1185, { packageCode: 'JG-000119', to: 1 })] },
  { id: '1003', kind: 'withdrawal', at: '2026-12-09T12:15', employeeId: 3, employee: 'Juliana Prado', terminal: 'Terminal 1', destinationId: 1, destination: 'Cozinha', items: [item('1', 3000, 3000, { from: 4 })] },
  { id: '1004', kind: 'transfer', at: '2026-12-09T15:20', employeeId: 4, employee: 'Rafael Souza', terminal: 'Terminal 3', items: [item('5', 2100, 2100, { packageCode: 'JG-000122', from: 2, to: 3 })] },
  { id: '1005', kind: 'withdrawal', at: '2026-12-10T07:50', employeeId: 7, employee: 'Paulo Santos', terminal: 'Terminal 4', destinationId: 2, destination: 'Produção', items: [item('2', 12000, 3000, { from: 1 })] },
  { id: '1006', kind: 'receipt', at: '2026-12-10T08:40', employeeId: 4, employee: 'Rafael Souza', terminal: 'Terminal 3', items: [item('5', 2100, 2100, { packageCode: 'JG-000122', to: 3 }), item('6', 1000, 1000, { packageCode: 'JG-000123', to: 3 }), item('9', 15000, 15000, { to: 4 })] },
  { id: '1007', kind: 'receipt', at: '2026-12-10T10:10', employeeId: 2, employee: 'Carlos Menezes', terminal: 'Terminal 4', items: [item('2', 12000, 12000, { to: 1 })] },
  { id: '1008', kind: 'withdrawal', at: '2026-12-10T11:45', employeeId: 6, employee: 'Marta Lima', terminal: 'Terminal 4', destinationId: 3, destination: 'Buffet do dia', items: [item('2', 3000, 3000, { from: 1 }), item('13', 12, 12, { from: 1 })] },
  { id: '1009', kind: 'discard', at: '2026-12-05T16:40', employeeId: 8, employee: 'Fernanda Costa', terminal: 'Terminal 3', reason: 'Vencido', items: [item('6', 1000, 1000, { from: 3 })] },
  { id: '1010', kind: 'adjust_out', at: '2026-12-11T17:05', employeeId: 8, employee: 'Fernanda Costa', terminal: 'Terminal 3', reason: 'Contagem: pacote rasgado não encontrado', items: [item('12', 680, 680, { from: 5 })] },
  { id: '1011', kind: 'adjust_in', at: '2026-12-11T17:10', employeeId: 8, employee: 'Fernanda Costa', terminal: 'Terminal 3', reason: 'Caixa encontrada no estoque seco', items: [item('14', 12, 12, { to: 4 })] },
  { id: '1012', kind: 'withdrawal', at: '2026-12-08T14:10', employeeId: 6, employee: 'Marta Lima', terminal: 'Terminal 1', destinationId: 1, destination: 'Cozinha', items: [item('5', 1900, 1900, { packageCode: 'JG-000117', from: 2 })] },
  { id: '1013', kind: 'withdrawal', at: '2026-12-12T08:30', employeeId: 9, employee: 'Diego Alves', terminal: 'Terminal 3', destinationId: 4, destination: 'Delivery', items: [item('10', 4000, 0, { from: 4 })] },
  { id: '1014', kind: 'transfer', at: '2026-12-12T09:15', employeeId: 3, employee: 'Juliana Prado', terminal: 'Terminal 3', items: [item('1', 400, 400, { from: 4, to: 5 })] },
];

export const movementKindLabel = (kind: MovementKind) => ({ receipt: 'Entrada', withdrawal: 'Retirada', transfer: 'Transferência', discard: 'Descarte', adjust_in: 'Ajuste (+)', adjust_out: 'Ajuste (−)' }[kind]);
export const movementIsAdjustment = (kind: MovementKind) => kind === 'adjust_in' || kind === 'adjust_out';
export const movementHasDivergence = (movement: Movement) => movement.items.some(row => row.shortfall > 0);
