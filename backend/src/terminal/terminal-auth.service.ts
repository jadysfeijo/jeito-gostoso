import { randomUUID } from 'node:crypto';
import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATALOG_UNITS = new Set(['g', 'ml', 'un']);
const CONTROL_MODES = new Set(['bulk', 'package']);
const STORAGE_TYPES = new Set(['dry', 'refrigerated', 'frozen']);
const PRESENTATION_KINDS = new Set(['unit', 'pack']);

export const TERMINAL_OPERATION = {
  type: 'jg_reference_check',
  name: 'Verificação de referência',
  description: 'Verificação técnica da autorização do terminal, sem alteração de estoque.',
} as const;
export const CATALOG_LINK_OPERATION = {
  type: 'jg_catalog_link_barcode',
  name: 'Vincular código à apresentação',
  description: 'Vincula um código novo a uma apresentação existente, com PIN.',
} as const;
export const STOCK_OPERATION_TYPES = new Set([
  'jg_stock_receipt', 'jg_stock_withdrawal', 'jg_stock_transfer', 'jg_stock_correction',
]);
export const STOCK_OPERATIONS = [
  { type: 'jg_stock_receipt', name: 'Dar entrada', description: 'Registra entrada BULK ou PACKAGE no estoque.' },
  { type: 'jg_stock_withdrawal', name: 'Retirar do estoque', description: 'Retira lotes ou uma embalagem inteira com destino.' },
  { type: 'jg_stock_transfer', name: 'Transferir', description: 'Transfere lotes ou uma embalagem entre locais.' },
  { type: 'jg_stock_correction', name: 'Descarte e ajuste', description: 'Corrige estoque com autorização de gestor ou administrador.' },
] as const;

@Injectable()
export class TerminalAuthService {
  private async verifyDevice(bearer: string | undefined) {
    if (!bearer || !/^Bearer [^\s]+$/.test(bearer)) throw new UnauthorizedException();
    const token = bearer.slice(7);
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_ANON_KEY;
    if (!url || !key) throw new ServiceUnavailableException('Terminal authorization unavailable');
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: bearer } },
    });
    const { data: identity, error } = await client.auth.getUser(token);
    if (error && (!error.status || error.status === 429 || error.status >= 500)) {
      throw new ServiceUnavailableException('Terminal authorization unavailable');
    }
    if (error || identity.user?.is_anonymous !== true) throw new UnauthorizedException();

    // Only read the session claim after Supabase verifies the JWT.
    let sessionId: unknown;
    try {
      sessionId = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')).session_id;
    } catch { throw new UnauthorizedException(); }
    if (typeof sessionId !== 'string' || !UUID.test(sessionId)) throw new UnauthorizedException();
    return { client, sessionId };
  }

  async authenticate(bearer: string | undefined): Promise<{ terminalId: string; sessionId: string }> {
    const { client, sessionId } = await this.verifyDevice(bearer);
    const { data: terminalId, error, status } = await client.rpc('jg_terminal_id');
    if (status === 401 || status === 403) throw new UnauthorizedException();
    if (error) throw new ServiceUnavailableException('Terminal authorization unavailable');
    if (typeof terminalId !== 'string' || !UUID.test(terminalId)) throw new UnauthorizedException();
    return { terminalId, sessionId };
  }

  async listEmployees(bearer: string | undefined, purpose?: unknown) {
    const { client } = await this.verifyDevice(bearer);
    const normalizedPurpose = purpose === undefined ? 'operator' : String(purpose);
    if (!['operator', 'link', 'catalog_link_barcode', 'stock'].includes(normalizedPurpose)) {
      throw new BadRequestException('Invalid terminal employee purpose');
    }
    const rpcPurpose = normalizedPurpose === 'link' ? 'catalog_link_barcode' : normalizedPurpose;
    const { data, error, status } = await client.rpc('jg_employee_picker', { p_purpose: rpcPurpose });
    if (status === 401 || status === 403) throw new UnauthorizedException();
    if (error || !Array.isArray(data)) throw new ServiceUnavailableException('Terminal employee list unavailable');

    const items = data.map(item => {
      if (typeof item?.id !== 'string' || !UUID.test(item.id) ||
          typeof item.displayName !== 'string' || typeof item.hasPin !== 'boolean') {
        throw new ServiceUnavailableException('Terminal employee list unavailable');
      }
      return { id: item.id, displayName: item.displayName, hasPin: item.hasPin };
    });
    return { items };
  }

  private async catalogRpc(bearer: string | undefined, fn: string, args: Record<string, unknown>) {
    const { client } = await this.verifyDevice(bearer);
    return this.catalogRpcClient(client, fn, args);
  }

  private async catalogRpcClient(client: SupabaseClient<any>, fn: string, args: Record<string, unknown>) {
    const { data, error, status } = await client.rpc(fn, args);
    if (status === 401 || error?.code === 'PT401') throw new UnauthorizedException();
    if (status === 403 || error?.code === 'PT403' || error?.code === '42501') throw new ForbiddenException();
    if (error?.code === 'PT400') throw new BadRequestException('Invalid terminal catalog request');
    if (error) throw new ServiceUnavailableException('Terminal catalog unavailable');
    return data;
  }

  private catalogProduct(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new ServiceUnavailableException('Terminal catalog unavailable');
    }
    const product = value as Record<string, unknown>;
    if (typeof product.id !== 'string' || !UUID.test(product.id) ||
        typeof product.name !== 'string' || !CATALOG_UNITS.has(String(product.baseUnit)) ||
        !CONTROL_MODES.has(String(product.controlMode)) ||
        (product.storageType !== null && !STORAGE_TYPES.has(String(product.storageType)))) {
      throw new ServiceUnavailableException('Terminal catalog unavailable');
    }
    return {
      id: product.id,
      name: product.name,
      baseUnit: product.baseUnit as 'g' | 'ml' | 'un',
      controlMode: product.controlMode as 'bulk' | 'package',
      storageType: product.storageType as 'dry' | 'refrigerated' | 'frozen' | null,
    };
  }

  private catalogQuantity(value: unknown): number | null {
    if (value === null) return null;
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
      throw new ServiceUnavailableException('Terminal catalog unavailable');
    }
    return value;
  }

  private catalogPresentation(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new ServiceUnavailableException('Terminal catalog unavailable');
    }
    const presentation = value as Record<string, unknown>;
    if (typeof presentation.id !== 'string' || !UUID.test(presentation.id) ||
        !PRESENTATION_KINDS.has(String(presentation.kind)) || typeof presentation.description !== 'string' ||
        (presentation.brand !== null && typeof presentation.brand !== 'string')) {
      throw new ServiceUnavailableException('Terminal catalog unavailable');
    }
    const result = {
      id: presentation.id,
      kind: presentation.kind as 'unit' | 'pack',
      description: presentation.description,
      brand: presentation.brand as string | null,
      defaultContent: this.catalogQuantity(presentation.defaultContent),
      containedQuantity: this.catalogQuantity(presentation.containedQuantity),
      baseQuantity: this.catalogQuantity(presentation.baseQuantity),
    };
    if (presentation.containedPresentation !== undefined) {
      const contained = presentation.containedPresentation;
      const containedRecord = contained && typeof contained === 'object' && !Array.isArray(contained)
        ? contained as Record<string, unknown>
        : null;
      const content = containedRecord?.content;
      if (!contained || typeof contained !== 'object' || Array.isArray(contained) ||
          typeof containedRecord?.name !== 'string' ||
          (content !== null &&
            (typeof content !== 'number' || !Number.isSafeInteger(content) || content <= 0))) {
        throw new ServiceUnavailableException('Terminal catalog unavailable');
      }
      return { ...result, containedPresentation: {
        name: containedRecord!.name,
        content: content as number | null,
      } };
    }
    return result;
  }

  async catalogLookup(bearer: string | undefined, code: unknown) {
    // Let the RPC authenticate/authorize before validating the input. This
    // preserves 401/403 precedence for requests without a terminal session.
    const normalizedCode = typeof code === 'string' ? code.trim() : '';
    const data = await this.catalogRpc(bearer, 'jg_terminal_catalog_lookup', { p_code: normalizedCode });
    const lookup = data && typeof data === 'object' && !Array.isArray(data)
      ? data as Record<string, unknown>
      : null;
    if (lookup?.status === 'not_found') return { status: 'not_found' as const };
    if (lookup?.status !== 'found' || !lookup.product || !lookup.presentation) {
      throw new ServiceUnavailableException('Terminal catalog unavailable');
    }
    return {
      status: 'found' as const,
      product: this.catalogProduct(lookup.product),
      presentation: this.catalogPresentation(lookup.presentation),
    };
  }

  async catalogSearch(bearer: string | undefined, query: unknown) {
    // The database guard runs before the RPC's PT400 input validation.
    const normalizedQuery = typeof query === 'string' ? query.trim() : '';
    const data = await this.catalogRpc(bearer, 'jg_terminal_catalog_search', { p_query: normalizedQuery });
    if (!Array.isArray(data)) throw new ServiceUnavailableException('Terminal catalog unavailable');
    return { items: data.map((item: unknown) => this.catalogProduct(item)) };
  }

  async listStockDestinations(bearer: string | undefined) {
    const { client } = await this.verifyDevice(bearer);
    const { data, error, status } = await client.rpc('jg_terminal_list_withdrawal_destinations');
    if (status === 401 || error?.code === 'PT401') throw new UnauthorizedException();
    if (status === 403 || error?.code === 'PT403' || error?.code === '42501') throw new ForbiddenException();
    if (error || !Array.isArray(data)) throw new ServiceUnavailableException('Terminal destinations unavailable');
    return { items: data.map((item: any) => {
      if (!item || typeof item.id !== 'string' || !UUID.test(item.id) || typeof item.name !== 'string') throw new ServiceUnavailableException('Terminal destinations unavailable');
      return { id: item.id, name: item.name };
    }) };
  }

  private async stockRpc(bearer: string | undefined, fn: string, args: Record<string, unknown>) {
    const { client } = await this.verifyDevice(bearer);
    const { data, error, status } = await client.rpc(fn, args);
    if (status === 401 || error?.code === 'PT401') throw new UnauthorizedException();
    if (status === 403 || error?.code === 'PT403' || error?.code === '42501') throw new ForbiddenException();
    if (error?.code === 'PT400') throw new BadRequestException('Invalid terminal stock request');
    if (error) throw new ServiceUnavailableException('Terminal stock unavailable');
    return data;
  }

  async stockProduct(bearer: string | undefined, productId: string) {
    const data = await this.stockRpc(bearer, 'jg_terminal_stock_product', { p_product_id: productId });
    if (!UUID.test(productId)) throw new BadRequestException('Invalid product id');
    if (data === null) throw new NotFoundException('Product not found');
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ServiceUnavailableException('Terminal stock unavailable');
    return data;
  }

  async stockLocation(bearer: string | undefined, locationId: string, query?: unknown) {
    const q = query === undefined ? '' : String(query).trim();
    const data = await this.stockRpc(bearer, 'jg_terminal_stock_locations', { p_location_id: locationId, p_search: q });
    if (!UUID.test(locationId)) throw new BadRequestException('Invalid location id');
    if (q.length > 160) throw new BadRequestException('Invalid stock search');
    if (!Array.isArray(data)) throw new ServiceUnavailableException('Terminal stock unavailable');
    if (data.length === 0) throw new NotFoundException('Location not found');
    const location = data[0];
    return { location: location?.location ?? { id: locationId }, items: location?.items ?? [] };
  }

  async stockPackage(bearer: string | undefined, code: string) {
    const data = await this.stockRpc(bearer, 'jg_terminal_stock_package', { p_code: code });
    if (!/^JG-[0-9]{6}$/.test(code)) throw new BadRequestException('Invalid package code');
    if (data === null) throw new NotFoundException('Package not found');
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ServiceUnavailableException('Terminal stock unavailable');
    return data;
  }

  async catalogPresentations(bearer: string | undefined, productId: string) {
    const { client } = await this.verifyDevice(bearer);
    if (!UUID.test(productId)) throw new BadRequestException('Invalid product id');
    const data = await this.catalogRpcClient(client, 'jg_terminal_catalog_presentations', { p_product_id: productId });
    if (!Array.isArray(data)) throw new ServiceUnavailableException('Terminal catalog unavailable');
    return { items: data.map((item: unknown) => this.catalogPresentationSummary(item)) };
  }

  private catalogPresentationSummary(value: unknown) {
    const presentation = this.catalogPresentation(value);
    const record = value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
    const barcodeCount = record?.barcodeCount;
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        typeof barcodeCount !== 'number' || !Number.isSafeInteger(barcodeCount) || barcodeCount < 0) {
      throw new ServiceUnavailableException('Terminal catalog unavailable');
    }
    return { ...presentation, barcodeCount };
  }

  async prepareOperation(bearer: string | undefined, type: unknown, idempotencyKey: unknown, command?: unknown) {
    const { client } = await this.verifyDevice(bearer);
    if ((!STOCK_OPERATION_TYPES.has(String(type)) && type !== TERMINAL_OPERATION.type && type !== CATALOG_LINK_OPERATION.type) || typeof idempotencyKey !== 'string' || !UUID.test(idempotencyKey)) {
      throw new BadRequestException('Invalid operation type or idempotency key');
    }
    const pCommand = type === TERMINAL_OPERATION.type ? { kind: 'reference_check', v: 1 } : command;
    if (type === CATALOG_LINK_OPERATION.type && !this.validCatalogLinkCommand(pCommand)) throw new BadRequestException('Invalid catalog link command');
    if (STOCK_OPERATION_TYPES.has(String(type)) && !this.validStockCommand(pCommand)) throw new BadRequestException('Invalid stock command');
    const { data, error, status } = await client.rpc('jg_prepare_operation', {
      p_operation_type: type,
      p_idempotency_key: idempotencyKey,
      p_command: pCommand,
      p_correlation_id: randomUUID(),
    });
    if (status === 401 || status === 403) throw new UnauthorizedException();
    if (error?.code === 'PT409') throw new ConflictException('Idempotency key already used');
    if (error || typeof data !== 'string' || !UUID.test(data)) {
      throw new ServiceUnavailableException('Terminal operation preparation unavailable');
    }
    return { operationId: data };
  }

  private validCatalogLinkCommand(value: unknown): boolean {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const command = value as Record<string, unknown>;
    return Object.keys(command).length === 5 && command.kind === 'catalog_link_barcode' && command.v === 1 &&
      typeof command.code === 'string' && command.code.trim().length > 0 && command.code.trim().length <= 200 &&
      ['ean8', 'ean13', 'upca', 'gtin14', 'other'].includes(String(command.symbology)) &&
      typeof command.presentationId === 'string' && UUID.test(command.presentationId);
  }

  private validStockCommand(value: unknown): boolean {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const command = value as Record<string, unknown>;
    if (command.v !== 1 || typeof command.kind !== 'string' || !Array.isArray(command.items) || command.items.length < 1 || command.items.length > 500) return false;
    if (!['stock_receipt', 'stock_withdrawal', 'stock_transfer', 'stock_correction'].includes(command.kind as string)) return false;
    if (command.kind === 'stock_withdrawal' && !this.validWithdrawalCommand(command)) return false;
    if (command.kind === 'stock_transfer' && !this.validTransferCommand(command)) return false;
    if (command.kind === 'stock_correction' && !this.validCorrectionCommand(command)) return false;
    return command.items.every(item => item && typeof item === 'object' && !Array.isArray(item));
  }

  private validCorrectionCommand(command: Record<string, unknown>): boolean {
    const allowed = new Set(['kind', 'v', 'mode', 'reason', 'note', 'items']);
    if (Object.keys(command).some(key => !allowed.has(key)) ||
        !['discard', 'adjust_in', 'adjust_out'].includes(String(command.mode)) ||
        typeof command.reason !== 'string' || command.reason.trim().length === 0 || command.reason.trim().length > 120 ||
        (command.note !== undefined && (typeof command.note !== 'string' || command.note.length > 2000))) return false;
    if (command.mode === 'discard' && !['vencido', 'estragado', 'avaria', 'outro'].includes(command.reason.trim())) return false;
    return (command.items as unknown[]).every(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      const value = item as Record<string, unknown>;
      if (Object.prototype.hasOwnProperty.call(value, 'packageCode')) {
        return Object.keys(value).length === 1 && typeof value.packageCode === 'string' && /^JG-[0-9]{6}$/.test(value.packageCode) && command.mode !== 'adjust_in';
      }
      const keys = Object.keys(value);
      return keys.every(key => ['presentationId', 'unitCount', 'locationId', 'expiryDate'].includes(key)) &&
        keys.includes('presentationId') && keys.includes('unitCount') && keys.includes('locationId') &&
        typeof value.presentationId === 'string' && UUID.test(value.presentationId) &&
        typeof value.locationId === 'string' && UUID.test(value.locationId) &&
        typeof value.unitCount === 'number' && Number.isSafeInteger(value.unitCount) && value.unitCount > 0 &&
        (value.expiryDate === undefined || (typeof value.expiryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.expiryDate)));
    });
  }

  private validTransferCommand(command: Record<string, unknown>): boolean {
    if (Object.keys(command).length !== 4 || typeof command.toLocationId !== 'string' || !UUID.test(command.toLocationId)) return false;
    const destinationId = command.toLocationId;
    return (command.items as unknown[]).every(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      const value = item as Record<string, unknown>;
      if (typeof value.packageCode === 'string') {
        return Object.keys(value).length === 1 && /^JG-[0-9]{6}$/.test(value.packageCode);
      }
      const hasPresentation = typeof value.presentationId === 'string' && UUID.test(value.presentationId);
      const hasProduct = typeof value.productId === 'string' && UUID.test(value.productId);
      return Object.keys(value).length === 3 && hasPresentation !== hasProduct &&
        typeof value.fromLocationId === 'string' && UUID.test(value.fromLocationId) &&
        typeof value.quantity === 'number' && Number.isSafeInteger(value.quantity) && value.quantity > 0 &&
        value.fromLocationId.toLowerCase() !== destinationId.toLowerCase();
    });
  }

  private validWithdrawalCommand(command: Record<string, unknown>): boolean {
    const destinationId = command.destinationId;
    if (Object.keys(command).length !== 4 || typeof destinationId !== 'string' || !UUID.test(destinationId)) return false;
    return (command.items as unknown[]).every(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      const value = item as Record<string, unknown>;
      if (typeof value.packageCode === 'string') {
        return Object.keys(value).length === 1 && /^JG-[0-9]{6}$/.test(value.packageCode);
      }
      return Object.keys(value).length === 3 && typeof value.presentationId === 'string' && UUID.test(value.presentationId) &&
        typeof value.locationId === 'string' && UUID.test(value.locationId) && typeof value.unitCount === 'number' &&
        Number.isSafeInteger(value.unitCount) && value.unitCount > 0;
    });
  }

  async activate(bearer: string | undefined, code: unknown): Promise<{ terminalId: string; name: string }> {
    if (typeof code !== 'string' || code.length !== 64 || /[^0-9a-f]/i.test(code)) {
      throw new BadRequestException('Invalid activation code');
    }
    const { client } = await this.verifyDevice(bearer);
    const { data, error, status } = await client.rpc('jg_activate_terminal_with_name', { p_token: code.toLowerCase() });
    if (status === 401 || status === 403) throw new UnauthorizedException();
    if (error?.code === 'PT409' || error?.code === '23505') {
      throw new ConflictException('Activation code unavailable');
    }
    if (error || typeof data?.terminalId !== 'string' || !UUID.test(data.terminalId) || typeof data.name !== 'string') {
      throw new ServiceUnavailableException('Terminal activation unavailable');
    }
    return { terminalId: data.terminalId, name: data.name };
  }
}
