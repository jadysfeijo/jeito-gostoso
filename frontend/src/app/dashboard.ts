import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { summarizeDashboard, terminalStatuses, type TerminalSummary } from './dashboard-model';
import type { EmployeeSummary } from './employee-list-model';
import { Badge, Button, Card } from './ui';

@Component({
  selector: 'jg-dashboard',
  imports: [RouterLink, Badge, Button, Card],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  readonly fixture = input.required<boolean>();
  readonly sim = input('');
  readonly auth = inject(AdminAuth);
  readonly firstName = computed(() => this.fixture() ? 'Ana' : this.auth.identity().name.split(/\s+/)[0]);
  readonly state = signal<'loading' | 'ready' | 'error' | 'denied'>('loading');
  readonly employees = signal<readonly EmployeeSummary[]>([]);
  readonly terminals = signal<readonly TerminalSummary[]>([]);
  readonly summary = computed(() => summarizeDashboard(this.employees(), this.terminals()));
  readonly statuses = terminalStatuses;
  readonly greeting = new Date().getHours() < 12 ? 'Bom dia' : new Date().getHours() < 18 ? 'Boa tarde' : 'Boa noite';
  readonly pending = computed(() => {
    const { withoutPin, withoutRole, awaitingActivation } = this.summary();
    const terminal = awaitingActivation.length === 1 ? awaitingActivation[0] : undefined;
    return [
      {
        kind: 'employee-without-pin', count: withoutPin.length,
        title: withoutPin.length === 1 ? 'Funcionário ativo sem PIN' : 'Funcionários ativos sem PIN',
        description: this.names(withoutPin.map(row => row.displayName.split(/\s+/)[0])),
        action: 'Configurar PIN', path: ['/admin/funcionarios'], query: { status: 'ativos', pin: 'sem' },
      },
      {
        kind: 'employee-without-role', count: withoutRole.length,
        title: withoutRole.length === 1 ? 'Funcionário ativo sem perfil' : 'Funcionários ativos sem perfil',
        description: this.names(withoutRole.map(row => row.displayName.split(/\s+/)[0])),
        action: 'Definir perfil', path: ['/admin/funcionarios'], query: { status: 'ativos', role: 'sem' },
      },
      {
        kind: 'terminal-pending-activation', count: awaitingActivation.length,
        title: terminal ? 'Terminal aguardando ativação' : 'Terminais aguardando ativação',
        description: awaitingActivation.map(row => '“' + row.name + '”').join(', '),
        action: 'Ver instruções', path: terminal ? ['/admin/terminais', terminal.id] : ['/admin/terminais'],
        query: terminal ? {} : { status: this.fixture() ? 'pendente' : 'awaiting_activation' },
      },
    ].filter(item => item.count > 0);
  });

  ngOnInit(): void {
    void this.load();
  }

  async load(retry = false): Promise<void> {
    this.state.set('loading');
    try {
      if (this.fixture()) {
        if (this.sim() === 'loadingPage' && !retry) return;
        if (this.sim() === 'listError' && !retry) throw new Error('Fixture load error');
        if (this.sim() !== 'empty') {
          const { fixtures } = await import('./fixtures');
          const reduced = this.sim() === 'reducedDashboard';
          const employees = reduced ? fixtures.employees.filter(({ id }) => id !== 3 && id !== 5 && id !== 11) : fixtures.employees;
          const terminals = reduced ? fixtures.terminals.filter(({ key }) => key !== 1 && key !== 5) : fixtures.terminals;
          this.employees.set(employees.map(({ id, name, active, roles, hasPin }) =>
            ({
              id: String(id), displayName: name, active, hasPin,
              roles: this.sim() === 'inactiveWithoutCredentials' && !active && !hasPin ? [] : roles,
            })));
          this.terminals.set(terminals.map(({ key, name, status }) =>
            ({ id: String(key), name, status: status === 'pending' ? 'awaiting_activation' : status })));
        }
      } else {
        const token = await this.auth.accessToken();
        if (!token) {
          this.state.set('denied');
          return;
        }
        const responses = await Promise.all(['employees', 'terminals'].map(resource =>
          fetch(`${this.auth.apiBase}/admin/${resource}`, {
            headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', redirect: 'error',
          })));
        if (responses.some(response => response.status === 401)) {
          this.auth.expire();
          return;
        }
        if (responses.some(response => response.status === 403)) {
          this.state.set('denied');
          await this.auth.denyAccess();
          return;
        }
        if (responses.some(response => !response.ok)) throw new Error('Dashboard unavailable');
        const [employees, terminals] = await Promise.all(responses.map(response => response.json()));
        if (!Array.isArray(employees.items) || !Array.isArray(terminals.items)) throw new Error('Invalid dashboard data');
        this.employees.set(employees.items);
        this.terminals.set(terminals.items);
      }
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }

  private names(names: string[]): string {
    return names.slice(0, 3).join(', ') + (names.length > 3 ? ` e mais ${names.length - 3}` : '');
  }
}
