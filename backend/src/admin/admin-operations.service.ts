import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { AdminAuthorizationService } from '../auth/admin-authorization.service';

export const EMPLOYEE_ROLES = ['administrator', 'stock_manager', 'operator'] as const;
export type EmployeeRole = typeof EMPLOYEE_ROLES[number];

export interface EmployeeSummary {
  id: string;
  displayName: string;
  active: boolean;
  roles: EmployeeRole[];
  hasPin: boolean;
}
const TERMINAL_STATUSES = ['awaiting_activation', 'active', 'revoked'] as const;
type TerminalStatus = typeof TERMINAL_STATUSES[number];

export interface TerminalSummary {
  id: string;
  name: string;
  status: TerminalStatus;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
@Injectable()
export class AdminOperationsService {
  constructor(private readonly authorization: AdminAuthorizationService) {}
  async call(authorization: string | undefined, fn: string, args: Record<string, unknown>): Promise<unknown> {
    await this.authorization.requireAdmin(authorization);
    return this.callAsCaller(authorization, fn, args);
  }
  private async callAsCaller(authorization: string | undefined, fn: string, args: Record<string, unknown>): Promise<unknown> {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_ANON_KEY;
    if (!url || !key) throw new ServiceUnavailableException('Supabase not configured');
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: authorization! } } });
    const { data, error } = await client.rpc(fn, args);
    if (error) throw new ServiceUnavailableException('Database operation failed');
    return data;
  }
  async listEmployees(token: string | undefined): Promise<{ items: EmployeeSummary[] }> {
    const data = await this.call(token, 'jg_admin_list_employees', {});
    if (!Array.isArray(data)) throw new ServiceUnavailableException('Unexpected database result');
    return { items: data.map(row => this.employeeSummary(row)) };
  }
  async getEmployee(token: string | undefined, id: string): Promise<EmployeeSummary> {
    if (!UUID.test(id)) {
      await this.authorization.requireAdmin(token);
      throw new BadRequestException('Invalid employee id');
    }
    const data = await this.call(token, 'jg_admin_get_employee', { p_employee_id: id });
    if (data === null) throw new NotFoundException('Employee not found');
    return this.employeeSummary(data);
  }
  private employeeSummary(data: unknown): EmployeeSummary {
    const row = data as Partial<EmployeeSummary> | null;
    if (!row || typeof row.id !== 'string' || !UUID.test(row.id) ||
        typeof row.displayName !== 'string' || typeof row.active !== 'boolean' ||
        !Array.isArray(row.roles) || !row.roles.every(role => EMPLOYEE_ROLES.includes(role)) ||
        typeof row.hasPin !== 'boolean') {
      throw new ServiceUnavailableException('Unexpected database result');
    }
    const { id, displayName, active, roles, hasPin } = row;
    return { id, displayName, active, roles, hasPin };
  }
  async createEmployee(token: string | undefined, name: unknown): Promise<{ employeeId: string }> {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) throw new BadRequestException('Invalid employee name');
    const data = await this.call(token, 'jg_admin_create_employee', { p_display_name: name.trim(), p_correlation_id: randomUUID() });
    if (typeof data !== 'string' || !UUID.test(data)) throw new ServiceUnavailableException('Unexpected database result');
    return { employeeId: data };
  }
  async listTerminals(token: string | undefined, search: unknown, status: unknown): Promise<{ items: TerminalSummary[] }> {
    await this.authorization.requireAdmin(token);
    if (search !== undefined && typeof search !== 'string') throw new BadRequestException('Invalid terminal search');
    if (status !== undefined && !TERMINAL_STATUSES.includes(status as TerminalStatus)) {
      throw new BadRequestException('Invalid terminal status');
    }

    const data = await this.callAsCaller(token, 'jg_admin_list_terminals', {
      p_search: search?.trim() ?? '',
      p_status: status ?? null,
    });
    if (!Array.isArray(data)) throw new ServiceUnavailableException('Unexpected database result');
    return { items: data.map(row => this.terminalSummary(row)) };
  }
  async getTerminal(token: string | undefined, id: string): Promise<TerminalSummary> {
    await this.authorization.requireAdmin(token);
    if (!UUID.test(id)) throw new BadRequestException('Invalid terminal id');
    const data = await this.callAsCaller(token, 'jg_admin_get_terminal', { p_terminal_id: id });
    if (data === null) throw new NotFoundException('Terminal not found');
    return this.terminalSummary(data);
  }
  private terminalSummary(data: unknown): TerminalSummary {
    const row = data as Partial<TerminalSummary> | null;
    if (!row || typeof row.id !== 'string' || !UUID.test(row.id) ||
        typeof row.name !== 'string' || !row.status || !TERMINAL_STATUSES.includes(row.status)) {
      throw new ServiceUnavailableException('Unexpected database result');
    }
    return { id: row.id, name: row.name, status: row.status };
  }
  async createTerminal(token: string | undefined, name: unknown): Promise<{ terminalId: string; activationCode: string; expiresAt: string }> {
    await this.authorization.requireAdmin(token);
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) throw new BadRequestException('Invalid terminal name');
    const data = await this.callAsCaller(token, 'jg_admin_create_terminal_with_code', {
      p_name: name.trim(), p_correlation_id: randomUUID(),
    }) as { terminalId?: unknown; activationCode?: unknown; expiresAt?: unknown } | null;
    if (typeof data?.terminalId !== 'string' || !UUID.test(data.terminalId) ||
        typeof data.activationCode !== 'string' || !/^[0-9a-f]{64}$/.test(data.activationCode) ||
        typeof data.expiresAt !== 'string' || !Number.isFinite(Date.parse(data.expiresAt))) {
      throw new ServiceUnavailableException('Unexpected database result');
    }
    return { terminalId: data.terminalId, activationCode: data.activationCode, expiresAt: data.expiresAt };
  }
  async setEmployeeActive(token: string | undefined, id: string, active: unknown): Promise<{ ok: true }> {
    if (!UUID.test(id) || typeof active !== 'boolean') throw new BadRequestException();
    await this.call(token, 'jg_admin_set_employee_active', { p_employee_id: id, p_active: active, p_correlation_id: randomUUID() });
    return { ok: true };
  }
  async setEmployeeRole(token: string | undefined, id: string, role: unknown, granted: unknown): Promise<{ ok: true }> {
    if (!UUID.test(id) || !EMPLOYEE_ROLES.includes(role as EmployeeRole) || typeof granted !== 'boolean') throw new BadRequestException();
    await this.call(token, 'jg_admin_set_employee_role', { p_employee_id: id, p_role: role, p_granted: granted, p_correlation_id: randomUUID() });
    return { ok: true };
  }
  async revokeTerminal(token: string | undefined, id: string): Promise<{ ok: true }> {
    if (!UUID.test(id)) throw new BadRequestException();
    await this.call(token, 'jg_admin_revoke_terminal', { p_terminal_id: id, p_correlation_id: randomUUID() });
    return { ok: true };
  }
}
