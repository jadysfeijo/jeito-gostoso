import { NgTemplateOutlet } from '@angular/common';
import { Component, InjectionToken, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { fixtures } from './fixtures';
import { Badge } from './ui';
import { filterTerminals, terminalStatusLabels, type TerminalStatus, type TerminalSummary } from './terminal-list-model';

export const TERMINAL_ACCESS_TOKEN = new InjectionToken<() => Promise<string | undefined>>('Terminal access token provider');

@Component({
  selector: 'jg-terminal-list',
  imports: [RouterLink, Badge, NgTemplateOutlet],
  templateUrl: './terminal-list.html',
  styleUrl: './terminal-list.css',
})
export class TerminalList implements OnInit {
  readonly fixture = input.required<boolean>();
  readonly status = input('');
  readonly q = input('');
  readonly sim = input('');
  readonly canManage = signal(false);
  readonly query = signal('');
  readonly selectedStatus = signal('');
  readonly items = signal<readonly TerminalSummary[]>([]);
  readonly state = signal<'loading' | 'ready' | 'denied' | 'error'>('loading');
  readonly labels = terminalStatusLabels;
  readonly results = computed(() => filterTerminals(this.items(), this.query(), this.selectedStatus()));
  readonly hasFilters = computed(() => Boolean(this.query().trim() || this.selectedStatus()));

  private readonly auth = inject(AdminAuth);
  private readonly accessToken = inject(TERMINAL_ACCESS_TOKEN, { optional: true });

  ngOnInit(): void {
    this.query.set(this.q() ?? '');
    this.selectedStatus.set(['awaiting_activation', 'active', 'revoked'].includes(this.status()) ? this.status() : '');
    void this.load();
  }

  async load(retry = false): Promise<void> {
    this.items.set([]);
    this.canManage.set(false);
    this.state.set('loading');
    try {
      if (this.fixture()) {
        if (this.sim() === 'loadingPage') return;
        if (this.sim() === 'listError' && !retry) throw new Error('Fixture load error');
        this.items.set(fixtures.terminals.map(({ key, name, status }) => ({
          id: `trm_${key}`,
          name,
          status: status === 'pending' ? 'awaiting_activation' : status === 'active' ? 'active' : 'revoked',
        })));
        this.canManage.set(this.sim() !== 'noPerm');
      } else {
        const token = await (this.accessToken ? this.accessToken() : this.auth.accessToken());
        if (!token) { this.state.set('denied'); return; }
        const response = await fetch(`${this.auth.apiBase}/admin/terminals`, {
          headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', redirect: 'error',
        });
        if (response.status === 401) this.auth.expire();
        if (response.status === 401 || response.status === 403) { this.state.set('denied'); return; }
        if (!response.ok) throw new Error('Terminal list unavailable');
        const { items, canManage } = await response.json() as { items: TerminalSummary[]; canManage?: boolean };
        if (!Array.isArray(items)) throw new Error('Invalid terminal list');
        this.items.set(items);
        this.canManage.set(canManage === undefined || canManage === true);
      }
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }

  clearFilters(): void {
    this.query.set('');
    this.selectedStatus.set('');
  }

  statusLabel(status: TerminalStatus): string {
    return this.labels[status];
  }

  moveMenuFocus(event: KeyboardEvent, menu: HTMLElement): void {
    const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)'));
    const index = items.indexOf(event.target as HTMLElement);
    let next: number;
    switch (event.key) {
      case 'ArrowDown': next = (index + 1) % items.length; break;
      case 'ArrowUp': next = (index - 1 + items.length) % items.length; break;
      case 'Home': next = 0; break;
      case 'End': next = items.length - 1; break;
      default: return;
    }
    event.preventDefault();
    items[next].focus();
  }
}
