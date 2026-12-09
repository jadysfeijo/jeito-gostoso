import { Component, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { fixtures } from './fixtures';
import { Badge, Button, Card, Field } from './ui';
import { roleLabels, type EmployeeRole } from './employee-list-model';

interface Employee {
  id: string;
  displayName: string;
  active: boolean;
  roles: EmployeeRole[];
  hasPin: boolean;
}

@Component({
  selector: 'jg-employee-detail',
  imports: [RouterLink, Badge, Button, Card, Field],
  templateUrl: './employee-detail.html',
  styleUrl: './employee-detail.css',
})
export class EmployeeDetail {
  readonly fixture = input(false);
  readonly id = input.required<string>();
  readonly action = input('');
  readonly created = input('');
  readonly sim = input('');
  readonly employee = signal<Employee | undefined>(undefined);
  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  readonly modal = signal<'new' | 'deactivate' | 'role' | 'pin' | undefined>(undefined);
  readonly modalError = signal('');
  readonly name = signal('');
  readonly nameError = signal('');
  readonly selectedRole = signal<EmployeeRole>('operator');
  readonly pin = signal('');
  readonly pinConfirmation = signal('');
  readonly busy = signal(false);
  readonly checklist = signal(false);
  readonly roleLabels = roleLabels;
  readonly router = inject(Router);
  private readonly auth = inject(AdminAuth);

  constructor() {
    effect(() => {
      const employeeId = this.id();
      this.created();
      // Route inputs are assigned after construction. Wait for the first
      // value, and also react when navigation reuses this component instance
      // (for example, /novo -> /fixture-...).
      if (!employeeId) return;
      if (employeeId === 'novo') this.openNew();
      else void this.load();
    });
  }

  private async token(): Promise<string | undefined> {
    return this.auth.accessToken();
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const token = await this.token();
    return fetch(`${this.auth.apiBase}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? ''}`, ...(init.headers ?? {}) },
      cache: 'no-store',
      redirect: 'error',
    });
  }

  private openNew(): void {
    this.state.set('ready');
    this.modal.set('new');
  }

  async load(): Promise<void> {
    this.state.set('loading');
    try {
      let employee: Employee | undefined;
      if (this.fixture()) {
        const row = fixtures.employees.find(item => String(item.id) === this.id());
        const createdName = this.id().startsWith('fixture-') ? sessionStorage.getItem('a04-created-name') : null;
        employee = row && { id: String(row.id), displayName: row.name, active: row.active, roles: [...row.roles], hasPin: row.hasPin };
        if (createdName) employee = { id: this.id(), displayName: createdName, active: true, roles: [], hasPin: false };
      } else {
        const response = await this.request(`/admin/employees/${encodeURIComponent(this.id())}`);
        if (response.status === 401) this.auth.expire();
        if (!response.ok) throw new Error('detail unavailable');
        employee = await response.json() as Employee;
      }
      if (!employee) throw new Error('not found');
      this.employee.set(employee);
      this.checklist.set(this.created() === '1');
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }

  async create(): Promise<void> {
    const cleaned = this.name().trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      this.nameError.set('Informe o nome do funcionário.');
      return;
    }
    this.busy.set(true);
    this.modalError.set('');
    try {
      let id: string;
      if (this.fixture()) {
        id = `fixture-${Date.now()}`;
        sessionStorage.setItem('a04-created-name', cleaned);
      } else {
        const response = await this.request('/admin/employees', { method: 'POST', body: JSON.stringify({ name: cleaned }) });
        if (!response.ok) throw new Error('create failed');
        id = (await response.json() as { employeeId: string }).employeeId;
      }
      await this.router.navigate(['/admin/funcionarios', id], { queryParams: { created: '1' } });
    } catch {
      this.modalError.set('Não foi possível criar o funcionário. Verifique a conexão e tente de novo.');
    } finally {
      this.busy.set(false);
    }
  }

  closeModal(): void {
    if (!this.busy()) this.modal.set(undefined);
  }

  askDeactivate(): void {
    this.modalError.set('');
    this.modal.set('deactivate');
  }

  async setActive(active: boolean): Promise<void> {
    const current = this.employee();
    if (!current) return;
    this.busy.set(true);
    this.modalError.set('');
    try {
      if (this.fixture()) {
        this.employee.set({ ...current, active });
      } else {
        const response = await this.request(`/admin/employees/${encodeURIComponent(current.id)}/active`, { method: 'PATCH', body: JSON.stringify({ active }) });
        if (!response.ok) throw new Error('active failed');
        this.employee.set({ ...current, active });
      }
      this.modal.set(undefined);
    } catch {
      this.modalError.set(active ? 'Não foi possível reativar. Verifique a conexão e tente de novo.' : 'Não foi possível desativar. Verifique a conexão e tente de novo.');
    } finally {
      this.busy.set(false);
    }
  }

  async saveRole(): Promise<void> {
    const current = this.employee();
    if (!current) return;
    this.busy.set(true);
    this.modalError.set('');
    try {
      if (!this.fixture()) {
        const response = await this.request(`/admin/employees/${encodeURIComponent(current.id)}/role`, { method: 'PATCH', body: JSON.stringify({ role: this.selectedRole(), granted: true }) });
        if (!response.ok) throw new Error('role failed');
      }
      this.employee.set({ ...current, roles: [...new Set([...current.roles, this.selectedRole()])] });
      this.modal.set(undefined);
    } catch {
      this.modalError.set('Não foi possível atualizar o perfil. Verifique a conexão e tente de novo.');
    } finally { this.busy.set(false); }
  }

  async savePin(): Promise<void> {
    const current = this.employee();
    if (!current || this.pin().length < 4 || this.pin() !== this.pinConfirmation()) {
      this.modalError.set('Informe um PIN válido e confirme o mesmo número.');
      return;
    }
    this.busy.set(true);
    this.modalError.set('');
    try {
      if (!this.fixture()) {
        const response = await this.request(`/admin/employees/${encodeURIComponent(current.id)}/pin`, { method: 'POST', body: JSON.stringify({ pin: this.pin(), confirmation: this.pinConfirmation() }) });
        if (!response.ok) throw new Error('pin failed');
      }
      this.employee.set({ ...current, hasPin: true });
      this.modal.set(undefined);
    } catch {
      this.modalError.set('Não foi possível configurar o PIN. Verifique a conexão e tente de novo.');
    } finally { this.busy.set(false); }
  }
}
