import { Component, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { fixtures } from './fixtures';
import { Badge, Button, Card, Field, ModalDialog, Icon } from './ui';
import { roleLabels, type EmployeeRole } from './employee-list-model';

interface Employee {
  id: string;
  displayName: string;
  active: boolean;
  roles: EmployeeRole[];
  hasPin: boolean;
}

const permissionRoles: readonly EmployeeRole[] = ['administrator', 'stock_manager', 'operator'];
const permissionLabels: Record<EmployeeRole, string> = {
  administrator: 'Administrador', stock_manager: 'Gestor de estoque', operator: 'Operador',
};
const permissionDescriptions: Record<EmployeeRole, string> = {
  administrator: 'Acesso ao painel administrativo.', stock_manager: 'Gestão de estoque.', operator: 'Uso dos terminais compartilhados.',
};

@Component({
  selector: 'jg-employee-detail',
  imports: [RouterLink, Badge, Button, Card, Field, ModalDialog, Icon],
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
  readonly modal = signal<'new' | 'deactivate' | 'role' | 'role-confirm' | 'pin' | undefined>(undefined);
  readonly modalError = signal('');
  readonly name = signal('');
  readonly nameError = signal('');
  readonly selectedRole = signal<EmployeeRole>('operator');
  readonly pin = signal('');
  readonly pinConfirmation = signal('');
  readonly busy = signal(false);
  readonly roleBusy = signal<EmployeeRole | undefined>(undefined);
  // A role removal is intentionally only a visual pending state until the
  // administrator confirms it. Keeping it separate from employee.roles
  // means that cancel never mutates the saved employee model.
  readonly pendingRoleRemoval = signal<EmployeeRole | undefined>(undefined);
  readonly roleErrors = signal<Partial<Record<EmployeeRole, string>>>({});
  readonly toast = signal<{ title: string; message: string; error?: boolean } | undefined>(undefined);
  readonly checklist = signal(false);
  readonly roleLabels = roleLabels;
  readonly permissionRoles = permissionRoles;
  readonly permissionLabels = permissionLabels;
  readonly permissionDescriptions = permissionDescriptions;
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
      this.modal.set(undefined);
      await this.router.navigate(['/admin/funcionarios', id], { queryParams: { created: '1' } });
    } catch {
      this.modalError.set('Não foi possível criar o funcionário. Verifique a conexão e tente de novo.');
    } finally {
      this.busy.set(false);
    }
  }

  closeModal(): void {
    if (this.busy()) return;
    if (this.modal() === 'role-confirm') this.pendingRoleRemoval.set(undefined);
    if (this.modal() === 'pin') this.clearPinFields();
    this.modal.set(undefined);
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

  async toggleRole(role: EmployeeRole, granted: boolean): Promise<void> {
    const current = this.employee();
    if (!current || this.roleBusy()) return;
    if (role === 'administrator' && !granted) {
      // The native checkbox has already toggled. Reflect that pending intent
      // in a signal so Angular can restore the checked state on cancellation.
      // The employee's actual roles are left untouched until confirmation.
      this.pendingRoleRemoval.set(role);
      this.selectedRole.set(role);
      this.modalError.set('');
      this.modal.set('role-confirm');
      return;
    }
    await this.updateRole(role, granted);
  }

  async confirmRoleRemoval(): Promise<void> {
    const role = this.pendingRoleRemoval();
    if (!role) return;
    this.modal.set(undefined);
    await this.updateRole(role, false);
    this.pendingRoleRemoval.set(undefined);
  }

  private async updateRole(role: EmployeeRole, granted: boolean): Promise<void> {
    const current = this.employee();
    if (!current) return;
    const previousRoles = current.roles;
    const nextRoles = granted ? [...new Set([...previousRoles, role])] : previousRoles.filter(item => item !== role);
    this.roleErrors.update(errors => ({ ...errors, [role]: undefined }));
    this.employee.set({ ...current, roles: nextRoles });
    this.roleBusy.set(role);
    try {
      if (!this.fixture()) {
        const response = await this.request(`/admin/employees/${encodeURIComponent(current.id)}/role`, { method: 'PATCH', body: JSON.stringify({ role, granted }) });
        if (!response.ok) throw new Error('role failed');
      }
      this.toast.set({ title: granted ? 'Perfil concedido' : 'Perfil revogado', message: `${permissionLabels[role]} · ${current.displayName}` });
    } catch {
      this.employee.set({ ...current, roles: previousRoles });
      this.roleErrors.update(errors => ({ ...errors, [role]: 'Não foi possível salvar. Tente de novo.' }));
      this.toast.set({ title: 'Não foi possível salvar o perfil', message: 'Nada foi alterado. Tente de novo.', error: true });
    } finally {
      this.roleBusy.set(undefined);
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
    if (!current) return;
    if (!this.pin()) {
      this.modalError.set('Informe o novo PIN.');
      this.focusPinNew();
      return;
    }
    if (this.pin().length !== 4) {
      this.modalError.set('O PIN precisa ter 4 números.');
      this.focusPinNew();
      return;
    }
    if (!this.pinConfirmation()) {
      this.modalError.set('Confirme o PIN.');
      this.focusPinConfirmation();
      return;
    }
    if (this.pin() !== this.pinConfirmation()) {
      this.modalError.set('Os PINs não conferem. Digite o mesmo PIN nos dois campos.');
      this.focusPinConfirmation();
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
      const replacing = current.hasPin;
      this.clearPinFields();
      this.modal.set(undefined);
      this.toast.set({ title: replacing ? 'PIN substituído' : 'PIN configurado', message: `${current.displayName} já pode confirmar operações no terminal.` });
    } catch {
      this.clearPinFields();
      this.modalError.set('Não foi possível salvar o PIN. Nada foi alterado; digite-o de novo.');
      this.focusPinNew();
    } finally { this.busy.set(false); }
  }

  openPin(): void {
    this.clearPinFields();
    this.modalError.set('');
    this.modal.set('pin');
  }

  updatePin(field: 'new' | 'confirm', input: HTMLInputElement): void {
    const value = input.value.replace(/\D/g, '').slice(0, 4);
    if (input.value !== value) input.value = value;
    if (field === 'new') this.pin.set(value);
    else this.pinConfirmation.set(value);
  }

  private clearPinFields(): void {
    this.pin.set('');
    this.pinConfirmation.set('');
  }

  private focusPinNew(): void {
    document.querySelector<HTMLInputElement>('[data-testid="pin.new"]')?.focus();
  }

  private focusPinConfirmation(): void {
    document.querySelector<HTMLInputElement>('[data-testid="pin.confirm"]')?.focus();
  }
}
