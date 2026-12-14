import { NgTemplateOutlet } from '@angular/common';
import { Component, InjectionToken, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmployeeSummary, filterEmployees, pageSize, roleLabels } from './employee-list-model';
import { AdminAuth } from './admin-auth';
import { Badge, Icon } from './ui';

export const ADMIN_ACCESS_TOKEN = new InjectionToken<() => Promise<string | undefined>>('Admin access token provider');

@Component({
  selector: 'jg-employee-list',
  imports: [RouterLink, Badge, NgTemplateOutlet, Icon],
  templateUrl: './employee-list.html',
  styleUrl: './employee-list.css',
})
export class EmployeeList implements OnInit {
  readonly fixture = input.required<boolean>();
  readonly status = input('');
  readonly pin = input('');
  readonly role = input('');
  readonly q = input('');
  readonly pg = input('');
  readonly sim = input('');
  readonly canManage = signal(false);
  readonly query = signal('');
  readonly selectedStatus = signal('');
  readonly selectedRole = signal('');
  readonly selectedPin = signal('');
  readonly descending = signal(false);
  readonly page = signal(1);
  readonly items = signal<readonly EmployeeSummary[]>([]);
  readonly state = signal<'loading' | 'ready' | 'denied' | 'error'>('loading');
  readonly roleLabels: Readonly<Record<string, string>> = roleLabels;

  private readonly auth = inject(AdminAuth);
  private readonly accessToken = inject(ADMIN_ACCESS_TOKEN, { optional: true });
  readonly hasFilters = computed(() => Boolean(this.query().trim() || this.selectedStatus() || this.selectedRole() || this.selectedPin()));
  readonly results = computed(() => filterEmployees(this.items(), {
    q: this.query(),
    status: this.selectedStatus(),
    role: this.selectedRole(),
    pin: this.selectedPin(),
  }, this.descending()));
  readonly pageCount = computed(() => Math.ceil(this.results().length / pageSize));
  readonly start = computed(() => (this.page() - 1) * pageSize);
  readonly visible = computed(() => this.results().slice(this.start(), this.start() + pageSize));

  ngOnInit(): void {
    this.selectedStatus.set(['ativos', 'inativos'].includes(this.status()) ? this.status() : '');
    this.selectedPin.set(['com', 'sem'].includes(this.pin()) ? this.pin() : '');
    this.selectedRole.set(this.role() === 'sem' || Object.hasOwn(roleLabels, this.role()) ? this.role() : '');
    this.query.set(this.q() ?? '');
    void this.load();
  }

  async load(retry = false): Promise<void> {
    this.canManage.set(false);
    this.items.set([]);
    this.state.set('loading');
    try {
      if (this.fixture()) {
        if (this.sim() === 'loadingPage') return;
        if (this.sim() === 'listError' && !retry) throw new Error('Fixture load error');
        const { fixtures } = await import('./fixtures');
        this.canManage.set(this.sim() !== 'noPerm');
        this.items.set((this.sim() === 'empty' ? [] : fixtures.employees).map(({ id, name, active, roles, hasPin }) =>
          ({ id: String(id), displayName: name, active, roles, hasPin })));
      } else {
        const token = await (this.accessToken ? this.accessToken() : this.auth.accessToken());
        if (!token) {
          this.state.set('denied');
          return;
        }
        const response = await fetch(`${this.auth.apiBase}/admin/employees`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          redirect: 'error',
        });
        if (response.status === 401) this.auth.expire();
        if (response.status === 401 || response.status === 403) {
          this.state.set('denied');
          return;
        }
        if (!response.ok) throw new Error('Employee list unavailable');
        const { items, canManage } = await response.json() as { items: EmployeeSummary[]; canManage?: boolean };
        if (!Array.isArray(items)) throw new Error('Invalid employee list');
        this.items.set(items);
        this.canManage.set(canManage === undefined || canManage === true);
      }
      const requestedPage = Number(this.pg());
      this.page.set(!retry && this.fixture() && Number.isInteger(requestedPage)
        ? Math.max(1, Math.min(requestedPage, this.pageCount())) : 1);
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }

  initials(name: string): string {
    const words = name.trim().split(/\s+/);
    return (words.length > 1 ? words[0][0] + words.at(-1)![0] : name.slice(0, 2)).toLocaleUpperCase('pt-BR');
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

  clearFilters(): void {
    this.query.set('');
    this.selectedStatus.set('');
    this.selectedRole.set('');
    this.selectedPin.set('');
    this.page.set(1);
  }
}
