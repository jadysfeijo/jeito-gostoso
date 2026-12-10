import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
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
const CATALOG_NAME_MAX = 120;
const PRODUCT_NAME_MAX = 160;
const BASE_UNITS = ['g', 'ml', 'un'] as const;
const CONTROL_MODES = ['bulk', 'package'] as const;
const STORAGE_TYPES = ['dry', 'refrigerated', 'frozen'] as const;
type Product = {
  id: string; name: string; categoryId: string | null; categoryName: string | null;
  baseUnit: typeof BASE_UNITS[number]; controlMode: typeof CONTROL_MODES[number];
  storageType: typeof STORAGE_TYPES[number]; minStock: number | null; active: boolean;
};
type ProductInput = {
  name?: string;
  categoryId?: string | null;
  baseUnit?: typeof BASE_UNITS[number];
  controlMode?: typeof CONTROL_MODES[number];
  storageType?: typeof STORAGE_TYPES[number];
  minStock?: number | null;
  active?: boolean;
};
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
  private async callCatalogRpc(authorization: string | undefined, fn: string, args: Record<string, unknown>): Promise<any> {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_ANON_KEY;
    if (!url || !key) throw new ServiceUnavailableException('Supabase not configured');
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: authorization! } } });
    const { data, error } = await client.rpc(fn, args);
    if (error) {
      if (error.code === '23505') throw new ConflictException('Catalog name already exists');
      if (error.code === '22023' || error.code === '23514' || error.code === '23503') throw new BadRequestException('Invalid catalog request');
      if (error.code === 'P0002') throw new NotFoundException('Catalog item not found');
      if (error.code === '55000') throw new ConflictException('Product conversion fields are locked');
      if (error.code === '42501') throw new ForbiddenException();
      throw new ServiceUnavailableException('Database operation failed');
    }
    return data;
  }

  private productName(value: unknown): string {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > PRODUCT_NAME_MAX) throw new BadRequestException('Invalid product name');
    return value.trim();
  }

  private enumValue<T extends readonly string[]>(value: unknown, values: T, message: string): T[number] {
    if (typeof value !== 'string' || !values.includes(value)) throw new BadRequestException(message);
    return value as T[number];
  }

  private productCategory(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'string') throw new BadRequestException('Invalid category id');
    return this.catalogUuid(value);
  }

  private minStock(value: unknown): number | null {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new BadRequestException('Invalid minimum stock');
    return value;
  }

  private productInput(body: unknown, partial = false): ProductInput {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Invalid product request');
    const input = body as Record<string, unknown>;
    const allowed = new Set(['name', 'categoryId', 'baseUnit', 'controlMode', 'storageType', 'minStock', 'active']);
    if (Object.keys(input).some(key => !allowed.has(key)) || (!partial && Object.keys(input).some(key => key === 'active')) || (partial && Object.keys(input).length === 0)) throw new BadRequestException('Invalid product request');
    const result: Record<string, unknown> = {};
    if ('name' in input) result.name = this.productName(input.name);
    if ('categoryId' in input) result.categoryId = this.productCategory(input.categoryId);
    if ('baseUnit' in input) result.baseUnit = this.enumValue(input.baseUnit, BASE_UNITS, 'Invalid base unit');
    if ('controlMode' in input) result.controlMode = this.enumValue(input.controlMode, CONTROL_MODES, 'Invalid control mode');
    if ('storageType' in input) result.storageType = this.enumValue(input.storageType, STORAGE_TYPES, 'Invalid storage type');
    if ('minStock' in input) result.minStock = this.minStock(input.minStock);
    if ('active' in input) {
      if (typeof input.active !== 'boolean') throw new BadRequestException('Invalid active flag');
      result.active = input.active;
    }
    return result as ProductInput;
  }

  private productSummary(row: any): Product {
    if (!row || typeof row.id !== 'string' || !UUID.test(row.id) || typeof row.name !== 'string' ||
      (row.category_id !== null && typeof row.category_id !== 'string') ||
      !BASE_UNITS.includes(row.base_unit) || !CONTROL_MODES.includes(row.control_mode) || !STORAGE_TYPES.includes(row.storage_type) ||
      (row.category_name !== null && typeof row.category_name !== 'string') ||
      (row.min_stock !== null && (!/^\d+$/.test(String(row.min_stock)) || !Number.isSafeInteger(Number(row.min_stock)))) ||
      typeof row.active !== 'boolean') {
      throw new ServiceUnavailableException('Unexpected database result');
    }
    return { id: row.id, name: row.name, categoryId: row.category_id, categoryName: row.category_name ?? null,
      baseUnit: row.base_unit, controlMode: row.control_mode, storageType: row.storage_type,
      minStock: row.min_stock === null ? null : Number(row.min_stock), active: row.active };
  }

  private async catalogClient(token: string | undefined) {
    await this.authorization.requireAdmin(token);
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_ANON_KEY;
    if (!url || !key) throw new ServiceUnavailableException('Supabase not configured');
    return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: token! } } });
  }

  async listProducts(token: string | undefined, query: Record<string, unknown>): Promise<{ items: Product[] }> {
    const client = await this.catalogClient(token);
    const allowed = new Set(['search', 'categoryId', 'controlMode', 'storageType', 'active', 'belowMinimum']);
    if (Object.keys(query).some(key => !allowed.has(key))) throw new BadRequestException('Invalid product filter');
    if (query.belowMinimum !== undefined) throw new BadRequestException('Below-minimum filter is reserved for M3');
    if (query.search !== undefined && typeof query.search !== 'string') throw new BadRequestException('Invalid product search');
    if (query.categoryId !== undefined) {
      if (typeof query.categoryId !== 'string') throw new BadRequestException('Invalid category filter');
      this.catalogUuid(query.categoryId);
    }
    if (query.controlMode !== undefined) this.enumValue(query.controlMode, CONTROL_MODES, 'Invalid control mode');
    if (query.storageType !== undefined) this.enumValue(query.storageType, STORAGE_TYPES, 'Invalid storage type');
    if (query.active !== undefined && query.active !== 'true' && query.active !== 'false') throw new BadRequestException('Invalid active filter');
    let request = client.from('products').select('id,name,category_id,base_unit,control_mode,storage_type,min_stock,active,product_categories(name)').order('name').order('id');
    if (query.search !== undefined) request = request.ilike('name', `%${String(query.search).trim()}%`);
    if (query.categoryId !== undefined) request = request.eq('category_id', query.categoryId as string);
    if (query.controlMode !== undefined) request = request.eq('control_mode', String(query.controlMode));
    if (query.storageType !== undefined) request = request.eq('storage_type', String(query.storageType));
    if (query.active !== undefined) request = request.eq('active', query.active === 'true');
    const { data, error } = await request;
    if (error || !Array.isArray(data)) throw new ServiceUnavailableException('Database operation failed');
    return { items: data.map((row: any) => this.productSummary({ ...row, category_name: row.product_categories?.name ?? null })) };
  }

  async getProduct(token: string | undefined, id: string): Promise<any> {
    const client = await this.catalogClient(token);
    const productId = this.catalogUuid(id);
    const productQuery = await client.from('products').select('id,name,category_id,base_unit,control_mode,storage_type,min_stock,active,product_categories(name)').eq('id', productId).maybeSingle();
    if (productQuery.error) throw new ServiceUnavailableException('Database operation failed');
    if (!productQuery.data) throw new NotFoundException('Product not found');
    const presentations = await client.from('product_presentations').select('id,product_id,brand_id,description,kind,default_content,contained_presentation_id,contained_quantity,conversion_locked_at,active,brands(name)').eq('product_id', productId).order('description').order('id');
    if (presentations.error || !Array.isArray(presentations.data)) throw new ServiceUnavailableException('Database operation failed');
    const presentationIds = presentations.data.map((row: any) => row.id);
    let barcodes: any[] = [];
    if (presentationIds.length) {
      const barcodeQuery = await client.from('presentation_barcodes').select('id,presentation_id,code,symbology,active').in('presentation_id', presentationIds).order('code').order('id');
      if (barcodeQuery.error || !Array.isArray(barcodeQuery.data)) throw new ServiceUnavailableException('Database operation failed');
      barcodes = barcodeQuery.data;
    }
    return { ...this.productSummary({ ...productQuery.data, category_name: (productQuery.data as any).product_categories?.name ?? null }), presentations: presentations.data.map((row: any) => ({
      id: row.id, productId: row.product_id, brandId: row.brand_id, brandName: row.brands?.name ?? null, description: row.description, kind: row.kind,
      defaultContent: row.default_content === null ? null : Number(row.default_content), containedPresentationId: row.contained_presentation_id,
      containedQuantity: row.contained_quantity, conversionLockedAt: row.conversion_locked_at, active: row.active,
      codes: barcodes.filter(code => code.presentation_id === row.id).map(code => ({ id: code.id, code: code.code, symbology: code.symbology, active: code.active })),
    })) };
  }

  async createProduct(token: string | undefined, body: unknown, idempotencyKey?: unknown, correlationId?: unknown): Promise<{ id: string; entity: string }> {
    await this.authorization.requireAdmin(token);
    const input = this.productInput(body);
    for (const key of ['name', 'baseUnit', 'controlMode', 'storageType'] as const) if (input[key] === undefined) throw new BadRequestException('Missing product field');
    const ids = this.mutationIds(idempotencyKey, correlationId);
    const data = await this.callCatalogRpc(token, 'jg_admin_create_product', { p_name: input.name, p_category_id: input.categoryId ?? null, p_base_unit: input.baseUnit, p_control_mode: input.controlMode, p_storage_type: input.storageType, p_min_stock: input.minStock ?? null, ...ids });
    if (!data || typeof data.id !== 'string' || data.entity !== 'product') throw new ServiceUnavailableException('Unexpected database result');
    return { id: data.id, entity: data.entity };
  }

  async updateProduct(token: string | undefined, id: string, body: unknown, idempotencyKey?: unknown, correlationId?: unknown): Promise<any> {
    await this.authorization.requireAdmin(token);
    const productId = this.catalogUuid(id);
    const input = this.productInput(body, true);
    if (input.active !== undefined && Object.keys(input).length !== 1) throw new BadRequestException('Active flag must be updated alone');
    if (input.active !== undefined) {
      const ids = this.mutationIds(idempotencyKey, correlationId);
      const data = await this.callCatalogRpc(token, 'jg_admin_set_product_active', { p_product_id: productId, p_active: input.active, ...ids });
      if (!data || data.id !== productId || data.entity !== 'product') throw new ServiceUnavailableException('Unexpected database result');
      return data;
    }
    const current = await this.getProduct(token, productId) as Product;
    const merged = { ...current, ...input };
    const ids = this.mutationIds(idempotencyKey, correlationId);
    const data = await this.callCatalogRpc(token, 'jg_admin_edit_product', { p_product_id: productId, p_name: this.productName(merged.name), p_category_id: merged.categoryId ?? null, p_base_unit: merged.baseUnit, p_control_mode: merged.controlMode, p_storage_type: merged.storageType, p_min_stock: merged.minStock ?? null, ...ids });
    if (!data || data.id !== productId || data.entity !== 'product') throw new ServiceUnavailableException('Unexpected database result');
    return data;
  }

  private catalogName(name: unknown): string {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > CATALOG_NAME_MAX) {
      throw new BadRequestException('Invalid catalog name');
    }
    return name.trim();
  }

  private catalogUuid(id: string): string {
    if (!UUID.test(id)) throw new BadRequestException('Invalid catalog id');
    return id;
  }

  private mutationIds(idempotencyKey: unknown, correlationId: unknown): { p_idempotency_key: string; p_correlation_id: string } {
    const key = idempotencyKey === undefined ? randomUUID() : idempotencyKey;
    const correlation = correlationId === undefined ? randomUUID() : correlationId;
    if (typeof key !== 'string' || !UUID.test(key) || typeof correlation !== 'string' || !UUID.test(correlation)) {
      throw new BadRequestException('Invalid mutation identifiers');
    }
    return { p_idempotency_key: key, p_correlation_id: correlation };
  }

  private catalogBody(body: unknown, expected: 'name' | 'active'): { name?: string; active?: boolean } {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('Invalid catalog request');
    }
    const keys = Object.keys(body as object);
    if (keys.length !== 1 || keys[0] !== expected) {
      throw new BadRequestException('Invalid catalog request');
    }
    const value = (body as Record<string, unknown>)[expected];
    if (expected === 'name') return { name: this.catalogName(value) };
    if (typeof value !== 'boolean') throw new BadRequestException('Invalid active flag');
    return { active: value };
  }

  async listCatalogReferences(token: string | undefined, kind: 'categories' | 'brands'): Promise<{ items: Array<{ id: string; name: string; active: boolean }> }> {
    await this.authorization.requireAdmin(token);
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_ANON_KEY;
    if (!url || !key) throw new ServiceUnavailableException('Supabase not configured');
    const table = kind === 'categories' ? 'product_categories' : 'brands';
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: token! } } });
    const { data, error } = await client.from(table).select('id,name,active').order('name').order('id');
    if (error || !Array.isArray(data)) throw new ServiceUnavailableException('Database operation failed');
    return { items: data.map((row: any) => ({ id: row.id, name: row.name, active: row.active })) };
  }

  async createCatalogReference(token: string | undefined, kind: 'category' | 'brand', body: unknown, idempotencyKey?: unknown, correlationId?: unknown): Promise<{ id: string; entity: string }> {
    await this.authorization.requireAdmin(token);
    const { name } = this.catalogBody(body, 'name');
    const ids = this.mutationIds(idempotencyKey, correlationId);
    const fn = kind === 'category' ? 'jg_admin_create_category' : 'jg_admin_create_brand';
    const data = await this.callCatalogRpc(token, fn, { p_name: name, ...ids });
    if (!data || typeof data.id !== 'string' || data.entity !== kind) throw new ServiceUnavailableException('Unexpected database result');
    return { id: data.id, entity: data.entity };
  }

  async updateCatalogReference(token: string | undefined, kind: 'category' | 'brand', id: string, body: { name?: unknown; active?: unknown }, idempotencyKey?: unknown, correlationId?: unknown): Promise<{ id: string; entity: string; active?: boolean }> {
    await this.authorization.requireAdmin(token);
    const catalogId = this.catalogUuid(id);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Invalid catalog request');
    const keys = Object.keys(body);
    if (keys.length !== 1 || (keys[0] !== 'name' && keys[0] !== 'active')) {
      throw new BadRequestException('Exactly one catalog field is required');
    }
    const ids = this.mutationIds(idempotencyKey, correlationId);
    const prefix = kind === 'category' ? 'category' : 'brand';
    const entityId = kind === 'category' ? { p_category_id: catalogId } : { p_brand_id: catalogId };
    if (body.name !== undefined) {
      const { name } = this.catalogBody(body, 'name');
      const data = await this.callCatalogRpc(token, `jg_admin_edit_${prefix}`, { ...entityId, p_name: name, ...ids });
      if (!data || data.id !== catalogId || data.entity !== kind) throw new ServiceUnavailableException('Unexpected database result');
      return { id: data.id, entity: data.entity };
    }
    if (typeof body.active !== 'boolean') throw new BadRequestException('Invalid active flag');
    const data = await this.callCatalogRpc(token, `jg_admin_set_${prefix}_active`, { ...entityId, p_active: body.active, ...ids });
    if (!data || data.id !== catalogId || data.entity !== kind || typeof data.active !== 'boolean') throw new ServiceUnavailableException('Unexpected database result');
    return { id: data.id, entity: data.entity, active: data.active };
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
