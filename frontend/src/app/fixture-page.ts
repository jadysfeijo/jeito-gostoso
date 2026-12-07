import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { fixtures } from './fixtures';
import { Badge, Card } from './ui';

interface RecordSummary {
  id: string;
  name: string;
  status: string;
  label: string;
  tone: 'ok' | 'off' | 'info' | 'err';
  hasPin?: boolean;
}

const terminalStatuses = {
  active: { status: 'ativo', label: 'Ativo', tone: 'ok' },
  pending: { status: 'pendente', label: 'Aguardando ativação', tone: 'info' },
  revoked: { status: 'revogado', label: 'Revogado', tone: 'err' },
} as const;

const records: Record<'employees' | 'terminals', readonly RecordSummary[]> = {
  employees: fixtures.employees.map(({id, name, active, hasPin}) => ({
    id: String(id), name, hasPin, status: active ? 'ativos' : 'inativos',
    label: active ? 'Ativo' : 'Inativo', tone: active ? 'ok' : 'off',
  })),
  terminals: fixtures.terminals.map(({key, name, status}) => ({
    id: String(key), name, ...terminalStatuses[status],
  })),
};

@Component({
  selector: 'jg-fixture-page',
  imports: [RouterLink, Badge, Card],
  template: `
    @if (section() === 'dashboard') {
      <h1>Painel</h1>
      <div class="cards shortcuts">
        <jg-card><a routerLink="funcionarios" [queryParams]="{status: 'ativos', pin: 'sem'}">Funcionários ativos sem PIN</a></jg-card>
        <jg-card><a routerLink="terminais" [queryParams]="{status: 'pendente'}">Terminais aguardando ativação</a></jg-card>
      </div>
    } @else {
      @if (id()) {
        @if (selected(); as row) {
          <h1>{{ row.name }}</h1>
          <jg-card>
            <jg-badge [tone]="row.tone">{{ row.label }}</jg-badge>
            @if (row.hasPin !== undefined) {
              <jg-badge [tone]="row.hasPin ? 'info' : 'warn'">{{ row.hasPin ? 'PIN configurado' : 'Sem PIN' }}</jg-badge>
            }
          </jg-card>
        } @else {
          <h1>Registro não encontrado</h1>
        }
        <p><a [routerLink]="section() === 'employees' ? '/admin/funcionarios' : '/admin/terminais'">Voltar para {{ section() === 'employees' ? 'funcionários' : 'terminais' }}</a></p>
      } @else {
        <h1>{{ title() }}</h1>
        <ul class="cards">
          @for (row of filtered(); track row.id) {
            <li><jg-card>
              <a [routerLink]="[row.id]">{{ row.name }}</a>
              <jg-badge [tone]="row.tone">{{ row.label }}</jg-badge>
            </jg-card></li>
          } @empty {
            <li>Nenhum registro encontrado.</li>
          }
        </ul>
      }
    }
  `,
  styles: `
    .cards { display: grid; gap: var(--space-3); grid-template-columns: repeat(2, minmax(0, 1fr));
      list-style: none; padding: 0; margin: 0; }
    jg-badge { margin-inline-start: var(--space-2); }
    @container (width <= 760px) { .shortcuts { grid-template-columns: 1fr; } }
    @container (width <= 720px) { .cards { grid-template-columns: 1fr; } }
  `,
})
export class FixturePage {
  readonly title = input.required<string>();
  readonly section = input.required<'dashboard' | 'employees' | 'terminals'>();
  readonly id = input<string>();
  readonly status = input<string>();
  readonly pin = input<string>();

  private readonly rows = computed(() => {
    const section = this.section();
    return section === 'dashboard' ? [] : records[section];
  });
  readonly selected = computed(() => this.rows().find(row => row.id === this.id()));
  readonly filtered = computed(() => this.rows().filter(row =>
    (!this.status() || row.status === this.status()) &&
    (this.pin() !== 'sem' || row.hasPin === false) &&
    (this.pin() !== 'com' || row.hasPin === true),
  ));
}
