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
  defaultLocationId?: string | null;
  defaultLocationName?: string | null;
  defaultLocationType?: typeof STORAGE_TYPES[number] | null;
}
export interface StorageLocationSummary { id: string; name: string; storageType: typeof STORAGE_TYPES[number]; active: boolean; terminalCount: number; }
export interface StockDestinationSummary { id: string; name: string; active: boolean; }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATALOG_NAME_MAX = 120;
const PRODUCT_NAME_MAX = 160;
const BASE_UNITS = ['g', 'ml', 'un'] as const;
const CONTROL_MODES = ['bulk', 'package'] as const;
const STORAGE_TYPES = ['dry', 'refrigerated', 'frozen'] as const;
const PRESENTATION_KINDS = ['unit', 'pack'] as const;
const BARCODE_SYMBOLOGIES = ['ean8', 'ean13', 'upca', 'gtin14', 'other'] as const;
type Product = {
  id: string; name: string; categoryId: string | null; categoryName: string | null;
  baseUnit: typeof BASE_UNITS[number]; controlMode: typeof CONTROL_MODES[number];
  // Recommended conservation; optional (decision 2026-12-14). Where an item is stored is chosen at stock entry.
  storageType: typeof STORAGE_TYPES[number] | null; minStock: number | null; active: boolean;
};
type ProductInput = {
  name?: string;
  categoryId?: string | null;
  baseUnit?: typeof BASE_UNITS[number];
  controlMode?: typeof CONTROL_MODES[number];
  storageType?: typeof STORAGE_TYPES[number] | null;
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
    if ('storageType' in input) result.storageType = input.storageType === null ? null : this.enumValue(input.storageType, STORAGE_TYPES, 'Invalid storage type');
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
      !BASE_UNITS.includes(row.base_unit) || !CONTROL_MODES.includes(row.control_mode) || (row.storage_type !== null && !STORAGE_TYPES.includes(row.storage_type)) ||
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

  private presentationId(id: string): string { return this.catalogUuid(id); }

  private presentationInput(body: unknown, partial = false): Record<string, unknown> {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Invalid presentation request');
    const input = body as Record<string, unknown>;
    const allowed = new Set(['productId', 'brandId', 'description', 'kind', 'defaultContent', 'containedPresentationId', 'containedQuantity']);
    if (Object.keys(input).some(key => !allowed.has(key)) || (!partial && Object.keys(input).some(key => key === 'active')) || (partial && Object.keys(input).length === 0)) throw new BadRequestException('Invalid presentation request');
    const out: Record<string, unknown> = {};
    if ('productId' in input) out.productId = this.catalogUuid(String(input.productId));
    if ('brandId' in input) out.brandId = input.brandId === null ? null : this.catalogUuid(String(input.brandId));
    if ('description' in input) {
      if (typeof input.description !== 'string' || !input.description.trim() || input.description.trim().length > 160) throw new BadRequestException('Invalid presentation description');
      out.description = input.description.trim();
    }
    if ('kind' in input) out.kind = this.enumValue(input.kind, PRESENTATION_KINDS, 'Invalid presentation kind');
    if ('defaultContent' in input) {
      if (input.defaultContent !== null && (typeof input.defaultContent !== 'number' || !Number.isSafeInteger(input.defaultContent) || input.defaultContent <= 0)) throw new BadRequestException('Invalid default content');
      out.defaultContent = input.defaultContent;
    }
    if ('containedPresentationId' in input) out.containedPresentationId = input.containedPresentationId === null ? null : this.catalogUuid(String(input.containedPresentationId));
    if ('containedQuantity' in input) {
      if (input.containedQuantity !== null && (typeof input.containedQuantity !== 'number' || !Number.isSafeInteger(input.containedQuantity) || input.containedQuantity < 2)) throw new BadRequestException('Invalid contained quantity');
      out.containedQuantity = input.containedQuantity;
    }
    return out;
  }

  private validatePresentationShape(input: Record<string, unknown>, kind: typeof PRESENTATION_KINDS[number]): void {
    if (kind === 'unit' && (input.containedPresentationId !== undefined && input.containedPresentationId !== null || input.containedQuantity !== undefined && input.containedQuantity !== null)) {
      throw new BadRequestException('Unit presentations cannot contain another presentation');
    }
    if (kind === 'pack' && input.defaultContent !== undefined && input.defaultContent !== null) {
      throw new BadRequestException('Pack presentations cannot have default content');
    }
    if (kind === 'pack' && (input.containedPresentationId === undefined || input.containedPresentationId === null || input.containedQuantity === undefined || input.containedQuantity === null)) {
      throw new BadRequestException('Pack presentations require contained presentation and quantity');
    }
  }

  private barcodeInput(body: unknown): { code: string; symbology: typeof BARCODE_SYMBOLOGIES[number] } {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Invalid barcode request');
    const input = body as Record<string, unknown>;
    if (Object.keys(input).length !== 2 || typeof input.code !== 'string' || !input.code.trim()) throw new BadRequestException('Invalid barcode request');
    return { code: input.code.trim(), symbology: this.enumValue(input.symbology, BARCODE_SYMBOLOGIES, 'Invalid barcode symbology') };
  }

  private presentationView(row: any, barcodes: any[], unitContents = new Map<string, number | null>) {
    const unitContent = row.kind === 'unit' ? (row.default_content === null ? null : Number(row.default_content)) : unitContents.get(row.contained_presentation_id) ?? null;
    const baseQuantity = row.kind === 'pack' && unitContent !== null ? unitContent * Number(row.contained_quantity) : unitContent;
    const codes = barcodes.filter(code => code.presentation_id === row.id).map(code => ({ id: code.id, code: code.code, symbology: code.symbology, active: code.active }));
    return { id: row.id, productId: row.product_id, brandId: row.brand_id, brandName: row.brands?.name ?? null, description: row.description, kind: row.kind,
      defaultContent: row.default_content === null ? null : Number(row.default_content), containedPresentationId: row.contained_presentation_id,
      containedQuantity: row.contained_quantity, conversionLockedAt: row.conversion_locked_at, active: row.active,
      hasBarcode: codes.some(code => code.active), baseQuantity, codes };
  }

  private async barcodeConflict(client: any, code: string, excludeId?: string): Promise<never | void> {
    let query = client.from('presentation_barcodes').select('code,product_presentations(id,description,products(id,name))').eq('code', code).eq('active', true);
    if (excludeId) query = query.neq('id', excludeId);
    const found = await query.maybeSingle();
    if (found.error) throw new ServiceUnavailableException('Database operation failed');
    if (found.data) {
      const presentation = found.data.product_presentations;
      throw new ConflictException({ message: 'Barcode is already active', code: found.data.code, current: { productId: presentation.products.id, productName: presentation.products.name, presentationId: presentation.id, presentationDescription: presentation.description } });
    }
  }

  async createPresentation(token: string | undefined, body: unknown, idempotencyKey?: unknown, correlationId?: unknown) {
    await this.authorization.requireAdmin(token);
    const input = this.presentationInput(body);
    for (const key of ['productId', 'description', 'kind'] as const) if (input[key] === undefined) throw new BadRequestException('Missing presentation field');
    this.validatePresentationShape(input, input.kind as typeof PRESENTATION_KINDS[number]);
    const data = await this.callCatalogRpc(token, 'jg_admin_create_presentation', { p_product_id: input.productId, p_brand_id: input.brandId ?? null, p_description: input.description, p_kind: input.kind, p_default_content: input.defaultContent ?? null, p_contained_presentation_id: input.containedPresentationId ?? null, p_contained_quantity: input.containedQuantity ?? null, ...this.mutationIds(idempotencyKey, correlationId) });
    if (!data || typeof data.id !== 'string' || data.entity !== 'presentation') throw new ServiceUnavailableException('Unexpected database result');
    const detail = await this.getProduct(token, String(input.productId));
    const presentation = detail.presentations.find((item: any) => item.id === data.id);
    if (!presentation) throw new ServiceUnavailableException('Unexpected database result');
    return { id: data.id, entity: data.entity, hasBarcode: presentation.hasBarcode, baseQuantity: presentation.baseQuantity };
  }

  async updatePresentation(token: string | undefined, id: string, body: unknown, idempotencyKey?: unknown, correlationId?: unknown) {
    await this.authorization.requireAdmin(token);
    const presentationId = this.presentationId(id);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Invalid presentation request');
    const input = body as Record<string, unknown>;
    if (Object.keys(input).length === 1 && 'active' in input) {
      if (typeof input.active !== 'boolean') throw new BadRequestException('Invalid active flag');
      const data = await this.callCatalogRpc(token, 'jg_admin_set_presentation_active', { p_presentation_id: presentationId, p_active: input.active, ...this.mutationIds(idempotencyKey, correlationId) });
      if (!data || data.id !== presentationId || data.entity !== 'presentation') throw new ServiceUnavailableException('Unexpected database result');
      const current = await this.getPresentationRow(token, presentationId);
      const detail = await this.getProduct(token, current.product_id);
      const presentation = detail.presentations.find((item: any) => item.id === presentationId);
      return { ...data, hasBarcode: presentation?.hasBarcode ?? false, baseQuantity: presentation?.baseQuantity ?? null };
    }
    const current = await this.getPresentationRow(token, presentationId);
    const updates = this.presentationInput(body, true);
    if ('productId' in updates || 'kind' in updates) {
      throw new BadRequestException('Product and presentation kind cannot be changed');
    }
    this.validatePresentationShape({ ...current, ...updates, containedPresentationId: 'containedPresentationId' in updates ? updates.containedPresentationId : current.contained_presentation_id, containedQuantity: 'containedQuantity' in updates ? updates.containedQuantity : current.contained_quantity, defaultContent: 'defaultContent' in updates ? updates.defaultContent : current.default_content }, current.kind);
    const brandId = 'brandId' in updates ? updates.brandId : current.brand_id;
    const description = 'description' in updates ? updates.description : current.description;
    const defaultContent = 'defaultContent' in updates ? updates.defaultContent : current.default_content;
    const containedPresentationId = 'containedPresentationId' in updates ? updates.containedPresentationId : current.contained_presentation_id;
    const containedQuantity = 'containedQuantity' in updates ? updates.containedQuantity : current.contained_quantity;
    const data = await this.callCatalogRpc(token, 'jg_admin_edit_presentation', { p_presentation_id: presentationId, p_brand_id: brandId, p_description: description, p_default_content: defaultContent, p_contained_presentation_id: containedPresentationId, p_contained_quantity: containedQuantity, ...this.mutationIds(idempotencyKey, correlationId) });
    if (!data || data.id !== presentationId || data.entity !== 'presentation') throw new ServiceUnavailableException('Unexpected database result');
    const detail = await this.getProduct(token, current.product_id);
    const presentation = detail.presentations.find((item: any) => item.id === presentationId);
    if (!presentation) throw new ServiceUnavailableException('Unexpected database result');
    return { ...data, hasBarcode: presentation.hasBarcode, baseQuantity: presentation.baseQuantity };
  }

  private async getPresentationRow(token: string | undefined, id: string): Promise<any> {
    const client = await this.catalogClient(token);
    const result = await client.from('product_presentations').select('id,product_id,brand_id,description,kind,default_content,contained_presentation_id,contained_quantity,conversion_locked_at,active,brands(name)').eq('id', id).maybeSingle();
    if (result.error) throw new ServiceUnavailableException('Database operation failed');
    if (!result.data) throw new NotFoundException('Presentation not found');
    return result.data;
  }

  async createBarcode(token: string | undefined, presentationId: string, body: unknown, idempotencyKey?: unknown, correlationId?: unknown) {
    const client = await this.catalogClient(token);
    const input = this.barcodeInput(body);
    const id = this.presentationId(presentationId);
    await this.getPresentationRow(token, id);
    await this.barcodeConflict(client, input.code);
    let data: any;
    try {
      data = await this.callCatalogRpc(token, 'jg_admin_create_barcode', { p_presentation_id: id, p_code: input.code, p_symbology: input.symbology, ...this.mutationIds(idempotencyKey, correlationId) });
    } catch (error) {
      await this.barcodeConflict(client, input.code);
      throw error;
    }
    if (!data || typeof data.id !== 'string' || data.entity !== 'barcode') throw new ServiceUnavailableException('Unexpected database result');
    return { id: data.id, entity: data.entity, code: input.code, symbology: input.symbology, active: true };
  }

  async updateBarcode(token: string | undefined, id: string, body: unknown, idempotencyKey?: unknown, correlationId?: unknown) {
    const client = await this.catalogClient(token);
    const barcodeId = this.catalogUuid(id);
    const current = await client.from('presentation_barcodes').select('id,code').eq('id', barcodeId).maybeSingle();
    if (current.error) throw new ServiceUnavailableException('Database operation failed');
    if (!current.data) throw new NotFoundException('Barcode not found');
    if (body && typeof body === 'object' && !Array.isArray(body) && Object.keys(body as object).length === 1 && 'active' in (body as object)) {
      if (typeof (body as Record<string, unknown>).active !== 'boolean') throw new BadRequestException('Invalid active flag');
      const active = (body as Record<string, unknown>).active;
      if (active) await this.barcodeConflict(client, current.data.code, barcodeId);
      let data: any;
      try {
        data = await this.callCatalogRpc(token, 'jg_admin_set_barcode_active', { p_barcode_id: barcodeId, p_active: active, ...this.mutationIds(idempotencyKey, correlationId) });
      } catch (error) {
        if (active) await this.barcodeConflict(client, current.data.code, barcodeId);
        throw error;
      }
      if (!data || data.id !== barcodeId || data.entity !== 'barcode') throw new ServiceUnavailableException('Unexpected database result');
      return data;
    }
    const input = this.barcodeInput(body);
    await this.barcodeConflict(client, input.code, barcodeId);
    let data: any;
    try {
      data = await this.callCatalogRpc(token, 'jg_admin_edit_barcode', { p_barcode_id: barcodeId, p_code: input.code, p_symbology: input.symbology, ...this.mutationIds(idempotencyKey, correlationId) });
    } catch (error) {
      await this.barcodeConflict(client, input.code, barcodeId);
      throw error;
    }
    if (!data || data.id !== barcodeId || data.entity !== 'barcode') throw new ServiceUnavailableException('Unexpected database result');
    return { id: barcodeId, entity: 'barcode', code: input.code, symbology: input.symbology };
  }

  async getBarcode(token: string | undefined, code: string) {
    const client = await this.catalogClient(token);
    const normalizedCode = code.trim();
    if (!normalizedCode) throw new BadRequestException('Invalid barcode');
    const result = await client.from('presentation_barcodes').select('id,code,symbology,active,presentation_id,product_presentations(id,description,kind,default_content,contained_quantity,products(id,name),brands(name))').eq('code', normalizedCode).eq('active', true).maybeSingle();
    if (result.error) throw new ServiceUnavailableException('Database operation failed');
    if (!result.data) throw new NotFoundException('Barcode not found');
    const row = result.data;
    // The generated Supabase relationship type is an array here, although the
    // barcode foreign key resolves to one presentation at runtime.
    const presentation = row.product_presentations as unknown as { id: string; description: string; kind: string; products: { id: string; name: string } } | null;
    if (!presentation || !presentation.products) throw new ServiceUnavailableException('Unexpected database result');
    return { code: row.code, symbology: row.symbology, active: row.active, product: { id: presentation.products.id, name: presentation.products.name }, presentation: { id: presentation.id, description: presentation.description, kind: presentation.kind } };
  }

  async listProducts(token: string | undefined, query: Record<string, unknown>): Promise<{ items: Product[] }> {
    const client = await this.catalogClient(token);
    const allowed = new Set(['search', 'categoryId', 'controlMode', 'storageType', 'active', 'belowMinimum']);
    if (Object.keys(query).some(key => !allowed.has(key))) throw new BadRequestException('Invalid product filter');
    if (query.belowMinimum !== undefined && query.belowMinimum !== 'true' && query.belowMinimum !== 'false') throw new BadRequestException('Invalid below-minimum filter');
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
    let items = data.map((row: any) => this.productSummary({ ...row, category_name: row.product_categories?.name ?? null }));
    if (query.belowMinimum !== undefined) {
      const stock = await this.callAsCaller(token, 'jg_admin_stock', { p_category_id: null, p_location_id: null, p_storage_type: null, p_below_minimum: null }) as any;
      const below = new Set((stock?.items ?? []).filter((item: any) => item.status === 'below_minimum').map((item: any) => item.id));
      items = items.filter(item => (query.belowMinimum === 'true') === below.has(item.id));
    }
    return { items };
  }

  private queryText(query: Record<string, unknown>, key: string): string | undefined {
    const value = query[key];
    if (value === undefined) return undefined;
    if (typeof value !== 'string' || !value.trim()) throw new BadRequestException(`Invalid ${key}`);
    return value.trim();
  }

  private queryUuid(query: Record<string, unknown>, key: string): string | undefined {
    const value = this.queryText(query, key);
    return value === undefined ? undefined : this.catalogUuid(value);
  }

  private queryBoolean(query: Record<string, unknown>, key: string): boolean | undefined {
    const value = query[key];
    if (value === undefined) return undefined;
    if (value !== 'true' && value !== 'false') throw new BadRequestException(`Invalid ${key}`);
    return value === 'true';
  }

  private queryDate(query: Record<string, unknown>, key: string): string | undefined {
    const value = this.queryText(query, key);
    if (value === undefined) return undefined;
    if (Number.isNaN(Date.parse(value))) throw new BadRequestException(`Invalid ${key}`);
    return value;
  }

  async listStock(token: string | undefined, query: Record<string, unknown>) {
    await this.authorization.requireAdmin(token);
    const allowed = new Set(['categoryId', 'locationId', 'storageType', 'belowMinimum']);
    if (Object.keys(query).some(key => !allowed.has(key))) throw new BadRequestException('Invalid stock filter');
    const categoryId = this.queryUuid(query, 'categoryId');
    const locationId = this.queryUuid(query, 'locationId');
    const storageType = this.queryText(query, 'storageType');
    if (storageType !== undefined) this.enumValue(storageType, STORAGE_TYPES, 'Invalid storage type');
    const belowMinimum = this.queryBoolean(query, 'belowMinimum');
    return this.callAsCaller(token, 'jg_admin_stock', { p_category_id: categoryId ?? null, p_location_id: locationId ?? null, p_storage_type: storageType ?? null, p_below_minimum: belowMinimum ?? null });
  }

  async listStockMovements(token: string | undefined, query: Record<string, unknown>) {
    await this.authorization.requireAdmin(token);
    const allowed = new Set(['from', 'to', 'type', 'productId', 'locationId', 'employeeId', 'destinationId', 'divergence', 'page', 'pageSize']);
    if (Object.keys(query).some(key => !allowed.has(key))) throw new BadRequestException('Invalid movement filter');
    const from = this.queryDate(query, 'from');
    const to = this.queryDate(query, 'to');
    if (from !== undefined && to !== undefined && Date.parse(from) >= Date.parse(to)) throw new BadRequestException('Invalid period');
    const type = this.queryText(query, 'type');
    if (type !== undefined) this.enumValue(type, ['receipt', 'withdrawal', 'transfer', 'discard', 'adjust_in', 'adjust_out'] as const, 'Invalid movement type');
    const pageText = this.queryText(query, 'page');
    const pageSizeText = this.queryText(query, 'pageSize');
    const page = pageText === undefined ? 1 : Number(pageText);
    const pageSize = pageSizeText === undefined ? 25 : Number(pageSizeText);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new BadRequestException('Invalid pagination');
    return this.callAsCaller(token, 'jg_admin_stock_movements', {
      p_from: from ?? null, p_to: to ?? null, p_kind: type ?? null, p_product_id: this.queryUuid(query, 'productId') ?? null,
      p_location_id: this.queryUuid(query, 'locationId') ?? null, p_employee_id: this.queryUuid(query, 'employeeId') ?? null,
      p_destination_id: this.queryUuid(query, 'destinationId') ?? null, p_divergence: this.queryBoolean(query, 'divergence') ?? null,
      p_page: page, p_page_size: pageSize,
    });
  }

  async getStockMovement(token: string | undefined, id: string) {
    await this.authorization.requireAdmin(token);
    const movementId = this.catalogUuid(id);
    const result = await this.callAsCaller(token, 'jg_admin_stock_movement', { p_id: movementId });
    if (!result) throw new NotFoundException('Stock movement not found');
    return result;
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
    const unitContents = new Map<string, number | null>(presentations.data.filter((row: any) => row.kind === 'unit').map((row: any) => [row.id, row.default_content === null ? null : Number(row.default_content)] as [string, number | null]));
    return { ...this.productSummary({ ...productQuery.data, category_name: (productQuery.data as any).product_categories?.name ?? null }), presentations: presentations.data.map((row: any) => this.presentationView(row, barcodes, unitContents)) };
  }

  async createProduct(token: string | undefined, body: unknown, idempotencyKey?: unknown, correlationId?: unknown): Promise<{ id: string; entity: string }> {
    await this.authorization.requireAdmin(token);
    const input = this.productInput(body);
    for (const key of ['name', 'baseUnit', 'controlMode'] as const) if (input[key] === undefined) throw new BadRequestException('Missing product field');
    const ids = this.mutationIds(idempotencyKey, correlationId);
    const data = await this.callCatalogRpc(token, 'jg_admin_create_product', { p_name: input.name, p_category_id: input.categoryId ?? null, p_base_unit: input.baseUnit, p_control_mode: input.controlMode, p_storage_type: input.storageType ?? null, p_min_stock: input.minStock ?? null, ...ids });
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
    const data = await this.callCatalogRpc(token, 'jg_admin_edit_product', { p_product_id: productId, p_name: this.productName(merged.name), p_category_id: merged.categoryId ?? null, p_base_unit: merged.baseUnit, p_control_mode: merged.controlMode, p_storage_type: merged.storageType ?? null, p_min_stock: merged.minStock ?? null, ...ids });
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

  private storageLocationInput(body: unknown, partial = false): { name?: string; storageType?: typeof STORAGE_TYPES[number]; active?: boolean } {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Invalid location request');
    const input = body as Record<string, unknown>;
    const allowed = new Set(['name', 'storageType', 'active']);
    if (Object.keys(input).some(key => !allowed.has(key)) || (partial && Object.keys(input).length === 0) || (!partial && Object.keys(input).includes('active'))) throw new BadRequestException('Invalid location request');
    const out: { name?: string; storageType?: typeof STORAGE_TYPES[number]; active?: boolean } = {};
    if ('name' in input) out.name = this.catalogName(input.name);
    if ('storageType' in input) out.storageType = this.enumValue(input.storageType, STORAGE_TYPES, 'Invalid storage type');
    if ('active' in input) { if (typeof input.active !== 'boolean') throw new BadRequestException('Invalid active flag'); out.active = input.active; }
    return out;
  }
  async listStorageLocations(token: string | undefined): Promise<{ items: StorageLocationSummary[] }> {
    const client = await this.catalogClient(token);
    const { data, error } = await client.from('storage_locations').select('id,name,storage_type,active,terminals:terminals!default_location_id(count)').order('name').order('id');
    if (error || !Array.isArray(data)) throw new ServiceUnavailableException('Database operation failed');
    return { items: data.map((row: any) => ({ id: row.id, name: row.name, storageType: row.storage_type, active: row.active, terminalCount: Number(row.terminals?.[0]?.count ?? 0) })) };
  }
  async createStorageLocation(token: string | undefined, body: unknown, idempotencyKey?: unknown, correlationId?: unknown) {
    await this.authorization.requireAdmin(token); const input = this.storageLocationInput(body);
    if (!input.name || !input.storageType) throw new BadRequestException('Name and storage type are required');
    const data = await this.callCatalogRpc(token, 'jg_admin_create_location', { p_name: input.name, p_storage_type: input.storageType, ...this.mutationIds(idempotencyKey, correlationId) });
    if (!data || data.entity !== 'location') throw new ServiceUnavailableException('Unexpected database result');
    return data;
  }
  async updateStorageLocation(token: string | undefined, id: string, body: unknown, idempotencyKey?: unknown, correlationId?: unknown) {
    await this.authorization.requireAdmin(token); const locationId = this.catalogUuid(id); const input = this.storageLocationInput(body, true);
    if (input.active !== undefined && Object.keys(input).length !== 1) throw new BadRequestException('Active flag must be updated alone');
    if (input.active !== undefined) return this.callCatalogRpc(token, 'jg_admin_set_location_active', { p_location_id: locationId, p_active: input.active, ...this.mutationIds(idempotencyKey, correlationId) });
    const current = (await this.listStorageLocations(token)).items.find(item => item.id === locationId);
    if (!current) throw new NotFoundException('Location not found');
    const data = await this.callCatalogRpc(token, 'jg_admin_edit_location', { p_location_id: locationId, p_name: input.name ?? current.name, p_storage_type: input.storageType ?? current.storageType, ...this.mutationIds(idempotencyKey, correlationId) });
    return data;
  }
  private stockDestinationBody(body: unknown, partial = false): { name?: string; active?: boolean } {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Invalid destination request');
    const input = body as Record<string, unknown>;
    const keys = Object.keys(input);
    if (partial ? (keys.length !== 1 || !['name', 'active'].includes(keys[0])) : (keys.length !== 1 || keys[0] !== 'name')) throw new BadRequestException('Invalid destination request');
    if (keys[0] === 'name') return { name: this.catalogName(input.name) };
    if (typeof input.active !== 'boolean') throw new BadRequestException('Invalid active flag');
    return { active: input.active };
  }
  async listStockDestinations(token: string | undefined): Promise<{ items: StockDestinationSummary[] }> {
    const data = await this.call(token, 'jg_admin_list_withdrawal_destinations', {});
    if (!Array.isArray(data)) throw new ServiceUnavailableException('Unexpected database result');
    return { items: data.map((row: any) => {
      if (!row || !UUID.test(row.id) || typeof row.name !== 'string' || typeof row.active !== 'boolean') throw new ServiceUnavailableException('Unexpected database result');
      return { id: row.id, name: row.name, active: row.active };
    }) };
  }
  async createStockDestination(token: string | undefined, body: unknown, idempotencyKey?: unknown, correlationId?: unknown) {
    await this.authorization.requireAdmin(token);
    const { name } = this.stockDestinationBody(body);
    return this.callCatalogRpc(token, 'jg_admin_create_withdrawal_destination', { p_name: name, ...this.mutationIds(idempotencyKey, correlationId) });
  }
  async updateStockDestination(token: string | undefined, id: string, body: unknown, idempotencyKey?: unknown, correlationId?: unknown) {
    await this.authorization.requireAdmin(token);
    const destinationId = this.catalogUuid(id);
    const input = this.stockDestinationBody(body, true);
    const ids = this.mutationIds(idempotencyKey, correlationId);
    if (input.active !== undefined) return this.callCatalogRpc(token, 'jg_admin_set_withdrawal_destination_active', { p_destination_id: destinationId, p_active: input.active, ...ids });
    return this.callCatalogRpc(token, 'jg_admin_edit_withdrawal_destination', { p_destination_id: destinationId, p_name: input.name, ...ids });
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
        typeof row.name !== 'string' || !row.status || !TERMINAL_STATUSES.includes(row.status) ||
        (row.defaultLocationId !== null && row.defaultLocationId !== undefined && typeof row.defaultLocationId !== 'string') ||
        (row.defaultLocationName !== null && row.defaultLocationName !== undefined && typeof row.defaultLocationName !== 'string') ||
        (row.defaultLocationType !== null && row.defaultLocationType !== undefined && !STORAGE_TYPES.includes(row.defaultLocationType))) {
      throw new ServiceUnavailableException('Unexpected database result');
    }
    const result: TerminalSummary = { id: row.id, name: row.name, status: row.status };
    if (row.defaultLocationId != null || row.defaultLocationName != null || row.defaultLocationType != null) {
      result.defaultLocationId = row.defaultLocationId ?? null;
      result.defaultLocationName = row.defaultLocationName ?? null;
      result.defaultLocationType = row.defaultLocationType ?? null;
    }
    return result;
  }
  async createTerminal(token: string | undefined, name: unknown, defaultLocationId?: unknown): Promise<{ terminalId: string; activationCode: string; expiresAt: string }> {
    await this.authorization.requireAdmin(token);
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) throw new BadRequestException('Invalid terminal name');
    if (defaultLocationId !== undefined && defaultLocationId !== null && (typeof defaultLocationId !== 'string' || !UUID.test(defaultLocationId))) throw new BadRequestException('Invalid location id');
    const data = await this.callAsCaller(token, 'jg_admin_create_terminal_with_code', {
      p_name: name.trim(), p_correlation_id: randomUUID(), ...(defaultLocationId !== undefined ? { p_default_location_id: defaultLocationId } : {}),
    }) as { terminalId?: unknown; activationCode?: unknown; expiresAt?: unknown } | null;
    if (typeof data?.terminalId !== 'string' || !UUID.test(data.terminalId) ||
        typeof data.activationCode !== 'string' || !/^[0-9a-f]{64}$/.test(data.activationCode) ||
        typeof data.expiresAt !== 'string' || !Number.isFinite(Date.parse(data.expiresAt))) {
      throw new ServiceUnavailableException('Unexpected database result');
    }
    return { terminalId: data.terminalId, activationCode: data.activationCode, expiresAt: data.expiresAt };
  }
  async setTerminalDefaultLocation(token: string | undefined, id: string, defaultLocationId: unknown) {
    await this.authorization.requireAdmin(token);
    // The terminal detail is read-only. This PATCH route only exposes the
    // default-location mutation; a request for another detail field must not
    // turn into a misleading UUID validation error.
    if (defaultLocationId === undefined) throw new NotFoundException('Terminal not found');
    if (!UUID.test(id) || (defaultLocationId !== null && typeof defaultLocationId !== 'string') || (typeof defaultLocationId === 'string' && !UUID.test(defaultLocationId))) throw new BadRequestException('Invalid terminal or location id');
    return this.callAsCaller(token, 'jg_admin_set_terminal_default_location', { p_terminal_id: id, p_location_id: defaultLocationId, p_correlation_id: randomUUID() });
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
