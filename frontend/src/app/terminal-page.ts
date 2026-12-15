import { DatePipe, DOCUMENT } from '@angular/common';
import { Component, HostListener, OnInit, inject, input, signal } from '@angular/core';
import { fixtures } from './fixtures';
import { BarcodeScanner, BarcodeScannerMode } from './barcode-scanner';
import { fixtureProducts } from './product-list-model';
import { Icon } from './ui';

type Screen = 'start' | 'camera' | 'unavailable' | 'denied' | 'manual' | 'activating' | 'error' | 'done' | 't02' | 't03' | 't04' | 't05' | 't06' | 't07' | 't08' | 't09' | 't10' | 't11';
type ErrorKind = 'invalid' | 'expired' | 'network' | 'unavailable';
type T02State = 'loading' | 'ready' | 'error' | 'empty';
type T02Error = 'unavailable' | 'network';
type Employee = { id: string | number; displayName?: string; name?: string; active?: boolean; roles?: readonly string[]; hasPin: boolean };
type T03Message = 'denied' | 'unavailable' | 'network';
type T04Message = 'invalid' | 'length' | 'empty' | 'unavailable' | 'network';
type T04Camera = 'requesting' | 'scanning' | 'denied' | 'unavailable';
type LookupProduct = { id: string; name: string; baseUnit: 'g' | 'ml' | 'un'; controlMode?: string; storageType: 'dry' | 'refrigerated' | 'frozen' | null; active?: boolean };
type LookupPresentation = { id: string; kind: 'unit' | 'pack'; description: string; brand: string | null; defaultContent: number | null; containedQuantity: number | null; baseQuantity: number | null; containedPresentation?: { name: string; content: number | null } };
type LookupResult = { status: 'found' | 'not_found'; product?: LookupProduct; presentation?: LookupPresentation };
type StockLocation = { id?: string | number; name: string; quantity: number };
type ProductStock = { totalQuantity: number; locations: readonly StockLocation[] };
type T09Location = { id: string | number; name: string; storageType?: string; isDefault?: boolean; active?: boolean };
type T09Lot = { id?: string; expiryDate?: string | null; quantity: number };
type T09Package = { code: string; quantity: number; expiryDate?: string | null; status?: string; presentation?: string; receivedAt?: string; receivedBy?: string };
type T09Product = { productId: string; productName: string; baseUnit: 'g' | 'ml' | 'un'; controlMode: 'bulk' | 'package'; quantity: number; lots?: readonly T09Lot[]; packages?: readonly T09Package[]; storageType?: string };
type T09PackageDetail = T09Package & { product?: { id?: string; name?: string; baseUnit?: string }; location?: { name?: string }; presentation?: string; lastMovementAt?: string };
type T06Location = { id: string; name: string; storageType: 'dry' | 'refrigerated' | 'frozen'; isDefault?: boolean };
type T06Item = { id: string; product: LookupProduct; presentation?: LookupPresentation; type: 'bulk' | 'newpkg'; unitCount?: number; packages?: { quantity: string; expiryDate: string }[]; expiryDate: string; location?: T06Location; value: string };
type T06State = 'empty' | 'item' | 'choose' | 'no-content' | 'review' | 'pin' | 'success';
type T07State = 'loading' | 'destination' | 'empty' | 'item' | 'review' | 'pin' | 'success' | 'error';
type T07Item = { id: string; productId: string; productName: string; baseUnit: string; type: 'bulk' | 'package'; quantity: number; requested: number; applied: number; shortfall: number; presentation?: string; equivalence?: string; location: { id: string | number; name: string; quantity: number }; packageCode?: string; packageStatus?: string; lastMovementAt?: string };

const terminalOperation = {
  id: '7b1e2c90-4a6d-4f3b-9c1e-2d5a8f0b3c47',
  name: 'Conferência de acesso',
  description: 'Verificação de teste do terminal (Módulo 1).',
};

const fixtureCode = '4d1102be'.repeat(8);

@Component({
  selector: 'jg-terminal-page',
  imports: [BarcodeScanner, Icon, DatePipe],
  templateUrl: './terminal-page.html',
  styleUrl: './terminal-page.css',
})
export class TerminalPage implements OnInit {
  readonly fixture = input(false);
  readonly screen = signal<Screen>('start');
  readonly cameraState = signal<'requesting' | 'scanning'>('requesting');
  readonly errorKind = signal<ErrorKind | undefined>(undefined);
  readonly code = signal('');
  readonly codeError = signal('');
  readonly terminalName = signal('');
  readonly online = signal(true);
  readonly busy = signal(false);
  readonly t02State = signal<T02State>('loading');
  readonly t02Error = signal<T02Error | undefined>(undefined);
  readonly employees = signal<readonly Employee[]>([]);
  readonly employeeQuery = signal('');
  readonly selectedEmployee = signal<Employee | undefined>(undefined);
  readonly pinNotice = signal<Employee | undefined>(undefined);
  readonly t03Employee = signal<Employee | undefined>(undefined);
  readonly t03Operation = terminalOperation;
  readonly pin = signal('');
  readonly t03Message = signal<T03Message | undefined>(undefined);
  readonly t03Success = signal(false);
  readonly t03Confirming = signal(false);
  readonly t04Step = signal<'home' | 'search' | 'product' | 'found' | 'not-found'>('home');
  readonly t04Query = signal('');
  readonly t04Results = signal<readonly LookupProduct[]>([]);
  readonly t04Message = signal<T04Message | undefined>(undefined);
  readonly t04Busy = signal(false);
  readonly t04CodeType = signal<'auto' | 'other'>('auto');
  readonly t04CameraState = signal<T04Camera>('requesting');
  readonly t04Code = signal('');
  readonly t04Product = signal<LookupProduct | undefined>(undefined);
  readonly t04Presentation = signal<LookupPresentation | undefined>(undefined);
  readonly t04Presentations = signal<readonly LookupPresentation[]>([]);
  readonly t04Stock = signal<ProductStock | undefined>(undefined);
  readonly t05Code = signal('');
  readonly t05Step = signal<'search' | 'presentation' | 'review' | 'identify' | 'pin' | 'success' | 'conflict'>('search');
  readonly t05Query = signal('');
  readonly t05Results = signal<readonly LookupProduct[]>([]);
  readonly t05Product = signal<LookupProduct | undefined>(undefined);
  readonly t05Presentations = signal<readonly (LookupPresentation & { active?: boolean; linkedCodeCount?: number })[]>([]);
  readonly t05Presentation = signal<(LookupPresentation & { active?: boolean; linkedCodeCount?: number }) | undefined>(undefined);
  readonly t05OperationId = signal('');
  readonly t05ConflictOwner = signal('');
  readonly t05Success = signal(false);
  readonly t07Destinations = signal<readonly { id: string | number; name: string }[]>([]);
  readonly t07State = signal<T07State>('loading');
  readonly t07SelectedDestination = signal<{ id: string | number; name: string } | undefined>(undefined);
  readonly t07Items = signal<readonly T07Item[]>([]);
  readonly t07Item = signal<T07Item | undefined>(undefined);
  readonly t07Message = signal<'pkg-out' | 'pkg-unknown' | 'pkg-dup' | 'unknown' | 'invalid' | 'network' | 'unavailable' | undefined>(undefined);
  readonly t07OperationId = signal('');
  readonly t07SuccessEmployee = signal<Employee | undefined>(undefined);
  readonly t09State = signal<'loading' | 'ok' | 'error' | 'network' | 'unavailable' | 'empty'>('loading');
  readonly t09Locations = signal<readonly T09Location[]>([]);
  readonly t09Location = signal<T09Location | undefined>(undefined);
  readonly t09Picking = signal(false);
  readonly t09Products = signal<readonly T09Product[]>([]);
  readonly t09Query = signal('');
  readonly t09Package = signal<T09PackageDetail | undefined>(undefined);
  readonly t09Error = signal<'unavailable' | 'network' | undefined>(undefined);
  readonly t11Code = signal('');
  readonly t02Mode = signal<'operation' | 'link'>('operation');
  readonly t06State = signal<T06State>('empty');
  readonly t06Query = signal('');
  readonly t06Message = signal<'unknown' | 'invalid' | 'network' | 'unavailable' | 'added' | undefined>(undefined);
  readonly t06Product = signal<LookupProduct | undefined>(undefined);
  readonly t06Presentation = signal<LookupPresentation | undefined>(undefined);
  readonly t06Item = signal<T06Item | undefined>(undefined);
  readonly t06Items = signal<readonly T06Item[]>([]);
  readonly t06Locations = signal<readonly T06Location[]>([]);
  readonly t06Location = signal<T06Location | undefined>(undefined);
  readonly t06OperationId = signal('');
  readonly t06PackageCodes = signal<readonly string[]>([]);
  readonly t06SuccessEmployee = signal<Employee | undefined>(undefined);
  readonly Number = Number;
  private readonly document = inject(DOCUMENT);
  private lastSubmitted = '';

  readonly apiBase = this.document.querySelector<HTMLMetaElement>('meta[name="jg-api-base"]')?.content.trim().replace(/\/$/, '') ?? '';

  async ngOnInit(): Promise<void> {
    if (this.fixture()) return;
    const saved = localStorage.getItem('jg-terminal-name');
    if (!saved) return;
    try {
      const response = await fetch(`${this.apiBase}/terminal/me`, { cache: 'no-store', redirect: 'error' });
      if (response.ok) {
        const data = await response.json() as { name?: string; terminalName?: string };
        this.terminalName.set(data.name ?? data.terminalName ?? saved);
        await this.openT04();
      } else if (response.status === 401) {
        localStorage.removeItem('jg-terminal-name');
      }
    } catch { /* The unactivated screen remains safe and usable offline. */ }
  }

  normalize(value: string): string { return value.replace(/[\s-]/g, '').toLowerCase(); }
  onCode(value: string): void {
    this.code.set(value);
    this.codeError.set('');
    this.errorKind.set(undefined);
  }
  count(): number { return this.normalize(this.code()).replace(/[^a-z0-9]/g, '').length; }

  startCamera(): void { this.screen.set('camera'); }
  goManual(): void { this.screen.set('manual'); }
  goStart(): void { this.screen.set('start'); this.errorKind.set(undefined); }
  onScannerMode(mode: BarcodeScannerMode): void { this.screen.set(mode); }
  onScannerCode(value: string): void {
    const normalized = this.normalize(value);
    this.code.set(normalized);
    if (normalized) void this.activate(normalized, true);
  }

  async submit(): Promise<void> {
    const normalized = this.normalize(this.code());
    this.code.set(normalized);
    if (!normalized) { this.codeError.set('Digite o código de ativação.'); return; }
    if (normalized.length !== 64) {
      const difference = 64 - normalized.length;
      this.codeError.set(difference > 0 ? `O código tem 64 caracteres. Faltam ${difference}.` : `O código tem 64 caracteres. Há ${Math.abs(difference)} a mais.`);
      return;
    }
    await this.activate(normalized, false);
  }

  // Enter is the delimiter emitted by USB readers. It follows the scanner
  // contract and forwards the value without duplicating business validation;
  // the activation endpoint remains authoritative for the code itself.
  submitReadCode(): void {
    const normalized = this.normalize(this.code());
    if (normalized) void this.activate(normalized, false);
  }

  async activate(value: string, fromQr: boolean): Promise<void> {
    const normalized = this.normalize(value);
    this.lastSubmitted = normalized;
    this.busy.set(true); this.screen.set('activating'); this.errorKind.set(undefined); this.online.set(navigator.onLine);
    // Let the pending state paint before an immediately fulfilled mock (or a
    // very fast local response) can move the screen to success/error. The
    // short minimum also makes the state observable for camera reads, whose
    // detector can emit in the same turn as the permission response.
    await new Promise<void>(resolve => setTimeout(resolve, 50));
    if (!navigator.onLine) { this.finishError('network', fromQr); return; }
    if (this.fixture()) {
      if (normalized === fixtureCode) { this.finishSuccess('Câmara fria'); return; }
      this.finishError('invalid', fromQr); return;
    }
    try {
      const response = await fetch(`${this.apiBase}/terminal/activate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: normalized }), cache: 'no-store', redirect: 'error' });
      if (response.ok) {
        const data = await response.json() as { name?: string; terminalName?: string };
        this.finishSuccess(data.name ?? data.terminalName ?? 'Terminal');
      } else if (response.status === 401 || response.status === 404) this.finishError('invalid', fromQr);
      else if (response.status === 410) this.finishError('expired', fromQr);
      else this.finishError('unavailable', fromQr);
    } catch { this.finishError('network', fromQr); }
  }

  private finishSuccess(name: string): void {
    this.busy.set(false); this.terminalName.set(name); localStorage.setItem('jg-terminal-name', name); this.screen.set('done');
  }
  private finishError(kind: ErrorKind, fromQr: boolean): void {
    this.busy.set(false); this.online.set(kind !== 'network'); this.errorKind.set(kind);
    // Invalid manual codes stay beside the field so the person can correct
    // them. Transport/server errors need the dedicated retry state even when
    // activation was submitted from the manual form.
    this.screen.set(kind === 'invalid' && !fromQr ? 'manual' : 'error');
  }
  async retry(): Promise<void> { if (this.lastSubmitted) await this.activate(this.lastSubmitted, true); }
  async continue(): Promise<void> { await this.openT04(); }
  async openT04(): Promise<void> {
    this.screen.set('t04'); this.t04Step.set('home'); this.t04Query.set(''); this.t04Results.set([]);
    this.t04Message.set(undefined); this.t04Code.set(''); this.t04Product.set(undefined); this.t04Presentation.set(undefined); this.t04Stock.set(undefined);
  }
  openT04Operation(screen: 't06' | 't07' | 't08' | 't09' | 't10'): void { if (screen === 't09') void this.openT09(); else if (screen === 't06') void this.openT06(); else this.screen.set(screen); }
  fixtureT06Locations(): readonly T06Location[] { return [{ id: 'cold', name: 'Câmara fria', storageType: 'refrigerated', isDefault: true }, { id: 'dry', name: 'Estoque seco', storageType: 'dry' }]; }
  fixtureT06Product(id: string, mode: 'bulk' | 'package' = 'bulk'): LookupProduct { const source = fixtureProducts.find(item => item.id === id) ?? fixtureProducts[0]; return { id: source.id, name: source.name, baseUnit: source.baseUnit, controlMode: mode, storageType: source.storageType }; }
  fixtureT06Presentation(product: LookupProduct, noContent = false): LookupPresentation { return product.id === '1' && !noContent ? { id: 'pres-creme-pack', kind: 'pack', description: 'Caixa com 27', brand: 'Vale Bom', defaultContent: null, containedQuantity: 27, baseQuantity: 5400, containedPresentation: { name: 'Caixinha 200 g', content: 200 } } : { id: `${product.id}-presentation`, kind: 'unit', description: noContent ? 'Embalagem sem conteúdo' : 'Embalagem', brand: null, defaultContent: noContent ? null : (product.baseUnit === 'un' ? null : 500), containedQuantity: null, baseQuantity: noContent ? null : (product.baseUnit === 'un' ? null : 500) }; }
  async openT06(): Promise<void> {
    this.screen.set('t06'); this.t06State.set('empty'); this.t06Query.set(''); this.t06Message.set(undefined); this.t06Product.set(undefined); this.t06Presentation.set(undefined); this.t06Item.set(undefined); this.t06Items.set([]); this.t06PackageCodes.set([]); this.t06SuccessEmployee.set(undefined);
    if (this.fixture()) { this.t06Locations.set(this.fixtureT06Locations()); this.t06Location.set(this.fixtureT06Locations()[0]); return; }
    try { const response = await fetch(`${this.apiBase}/terminal/me`, { cache: 'no-store', redirect: 'error' }); const data = await response.json() as { locations?: T06Location[]; defaultLocationId?: string; defaultLocation?: T06Location }; const locations = data.locations ?? (data.defaultLocation ? [{ ...data.defaultLocation, isDefault: true }] : []); this.t06Locations.set(locations); this.t06Location.set(locations.find(item => item.id === data.defaultLocationId || item.isDefault)); } catch { this.t06Locations.set([]); this.t06Location.set(undefined); }
  }
  t06Text(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR'); }
  t06Format(value: number): string { return value.toLocaleString('pt-BR'); }
  t06Equivalence(item: T06Item): string { const p = item.presentation; const count = item.unitCount ?? 0; if (!p) return ''; if (p.containedQuantity && p.containedPresentation?.content) return `${count} caixas × ${p.containedQuantity} = ${count * p.containedQuantity} un = ${this.t06Format(count * p.containedQuantity * p.containedPresentation.content)} g`; if (p.defaultContent) return `${count} un × ${p.defaultContent} g = ${this.t06Format(count * p.defaultContent)} g`; return `${count} un`; }
  async t06Lookup(value = this.t06Query()): Promise<void> {
    const raw = value.trim(); this.t06Query.set(value); this.t06Message.set(undefined); if (!raw) return;
    const isCode = /\d/.test(raw); const normalized = raw.replace(/[\s-]/g, ''); if (isCode && [8, 12, 13, 14].includes(normalized.length) && !this.t04CheckDigit(normalized)) { this.t06Message.set('invalid'); return; }
    if (!isCode) { if (this.t06Text(raw).length >= 2) { this.t06State.set('choose'); this.t06Product.set(this.fixtureT06Product('1')); } return; }
    try {
      let result: LookupResult;
      if (this.fixture()) { const product = normalized === '2000001000014' ? this.fixtureT06Product('1') : normalized === '7890000000000' ? this.fixtureT06Product('4', 'package') : normalized === '7890000000017' ? this.fixtureT06Product('1') : undefined; result = product ? { status: 'found', product, presentation: this.fixtureT06Presentation(product, normalized === '7890000000017') } : { status: 'not_found' }; }
      else { const response = await fetch(`${this.apiBase}/terminal/catalog/lookup?code=${encodeURIComponent(normalized)}`, { cache: 'no-store', redirect: 'error' }); if (response.status === 503) { this.t06Message.set('unavailable'); return; } if (!response.ok) throw new Error('lookup'); result = await response.json() as LookupResult; }
      if (result.status !== 'found' || !result.product || !result.presentation) { this.t06Message.set('unknown'); return; }
      if (result.product.controlMode === 'bulk' && !result.presentation.defaultContent && !result.presentation.containedQuantity) { this.t06Product.set(result.product); this.t06Presentation.set(result.presentation); this.t06State.set('no-content'); return; }
      this.t06Product.set(result.product); this.t06Presentation.set(result.presentation); this.t06Item.set({ id: crypto.randomUUID(), product: result.product, presentation: result.presentation, type: result.product.controlMode === 'package' ? 'newpkg' : 'bulk', unitCount: 1, packages: result.product.controlMode === 'package' ? [{ quantity: '', expiryDate: '' }] : undefined, expiryDate: '', location: this.t06Location(), value: '' }); this.t06State.set('item');
    } catch { this.t06Message.set('network'); }
  }
  t06SetQuantity(value: string): void { const item = this.t06Item(); if (item) this.t06Item.set({ ...item, unitCount: value === '' ? undefined : Number(value) }); }
  t06SetValue(value: string): void { const item = this.t06Item(); if (item) this.t06Item.set({ ...item, value }); }
  t06SetLocation(id: string): void { const item = this.t06Item(); const location = this.t06Locations().find(place => place.id === id); this.t06Location.set(location); if (item) this.t06Item.set({ ...item, location }); }
  t06SetPackageQuantity(index: number, value: string): void { const item = this.t06Item(); if (!item?.packages) return; const packages = item.packages.map((entry, position) => position === index ? { ...entry, quantity: value } : entry); this.t06Item.set({ ...item, packages }); }
  t06Id(): string { return `t06-${Date.now()}-${Math.random()}`; }
  t06InvalidQty(): boolean { const quantity = this.t06Item()?.unitCount; return !Number.isInteger(quantity) || (quantity ?? 0) <= 0; }
  t06InvalidPackage(): boolean { return Boolean(this.t06Item()?.packages?.some(entry => !/^\d+$/.test(entry.quantity) || Number(entry.quantity) <= 0)); }
  t06InvalidValue(): boolean { const value = this.t06Item()?.value.trim() ?? ''; return Boolean(value && !/^\d+(,\d{1,2})?$/.test(value)); }
  t06CannotAdd(): boolean { const item = this.t06Item(); return !item?.location || (item.type === 'bulk' ? this.t06InvalidQty() : this.t06InvalidPackage()) || this.t06InvalidValue(); }
  t06AddPackage(): void { const item = this.t06Item(); if (item) this.t06Item.set({ ...item, packages: [...(item.packages ?? []), { quantity: '', expiryDate: '' }] }); }
  t06RemovePackage(index: number): void { const item = this.t06Item(); if (item?.packages) this.t06Item.set({ ...item, packages: item.packages.filter((_, position) => position !== index) }); }
  t06LocationWarning(): boolean { const item = this.t06Item(); return Boolean(item?.location && item.product.storageType && item.location.storageType !== item.product.storageType); }
  t06AddItem(): void { const item = this.t06Item(); if (!item) return; const invalidValue = item.value.trim() && !/^\d+(,\d{1,2})?$/.test(item.value.trim()); if (invalidValue) { this.t06Message.set(undefined); return; } if (item.type === 'bulk' && (!Number.isInteger(item.unitCount) || (item.unitCount ?? 0) <= 0)) return; if (item.type === 'newpkg' && (!item.packages?.length || item.packages.some(entry => !/^\d+$/.test(entry.quantity) || Number(entry.quantity) <= 0))) return; if (!item.location) return; this.t06Items.update(items => [...items, item]); this.t06Item.set(undefined); this.t06State.set('empty'); this.t06Message.set('added'); }
  t06RemoveItem(id: string): void { this.t06Items.update(items => items.filter(item => item.id !== id)); }
  t06Review(): void { if (this.t06Items().length) this.t06State.set('review'); }
  t06Back(): void { if (this.t06State() === 'item' || this.t06State() === 'choose' || this.t06State() === 'no-content') { this.t06State.set('empty'); this.t06Item.set(undefined); return; } if (this.t06State() === 'review') this.t06State.set('empty'); else void this.openT04(); }
  async t06Prepare(): Promise<void> { const items = this.t06Items(); if (!items.length) return; if (this.fixture()) { this.t06OperationId.set('t06-demo-operation'); this.t02Mode.set('operation'); await this.openT02(); return; } try { const command = { kind: 'stock_receipt', v: 1, items: items.map(item => item.type === 'bulk' ? { presentationId: item.presentation?.id, unitCount: item.unitCount, locationId: item.location?.id, ...(item.expiryDate ? { expiryDate: item.expiryDate } : {}), ...(item.value ? { purchaseValueCents: Math.round(Number(item.value.replace(',', '.')) * 100) } : {}) } : { productId: item.product.id, ...(item.presentation ? { presentationId: item.presentation.id } : {}), packages: item.packages?.map(entry => ({ quantity: Number(entry.quantity), ...(entry.expiryDate ? { expiryDate: entry.expiryDate } : {}) })), locationId: item.location?.id }) }; const response = await fetch(`${this.apiBase}/terminal/operations/prepare`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'jg_stock_receipt', command }), cache: 'no-store', redirect: 'error' }); if (!response.ok) throw new Error('prepare'); const data = await response.json() as { operationId?: string; id?: string }; this.t06OperationId.set(data.operationId ?? data.id ?? ''); this.t02Mode.set('operation'); await this.openT02(); } catch { this.t06Message.set('network'); } }
  t06OperationName(): string { return 'Entrada de mercadorias'; }
  t06OperationDescription(): string { return `${this.t06Items().length} item(ns)`; }
  async t06ConfirmPin(): Promise<void> { if (this.t03Confirming() || this.pin().length !== 4 || !this.t03Employee()) return; const entered = this.pin(); this.clearPin(); this.t03Confirming.set(true); this.t03Message.set(undefined); try { let response: Response; if (this.fixture()) response = new Response(JSON.stringify({ ok: entered === '1234', packageCodes: ['JG-000201', 'JG-000202'] }), { status: 200 }); else response = await fetch(`${this.apiBase}/terminal/operations/confirm`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operationId: this.t06OperationId(), employeeId: String(this.t03Employee()?.id), pin: entered }), cache: 'no-store', redirect: 'error' }); const data = await response.json() as { ok?: boolean; reason?: string; packageCodes?: string[] }; if (response.ok && data.ok) { this.t06PackageCodes.set(data.packageCodes ?? []); this.t06SuccessEmployee.set(this.t03Employee()); this.t06State.set('success'); this.screen.set('t06'); } else this.t03Message.set(data.reason === 'unavailable' || response.status === 503 ? 'unavailable' : 'denied'); } catch { this.online.set(false); this.t03Message.set('network'); } finally { this.t03Confirming.set(false); } }
  private fixtureT09Locations(): readonly T09Location[] { return [{ id: 'cold', name: 'Câmara fria', storageType: 'refrigerated', isDefault: true, active: true }, { id: 'dry', name: 'Estoque seco', storageType: 'dry', active: true }]; }
  private fixtureT09Products(): readonly T09Product[] { return [
    { productId: 'cream', productName: 'Creme de leite', baseUnit: 'g', controlMode: 'bulk', quantity: 4300, storageType: 'dry', lots: [{ expiryDate: '2027-01-20', quantity: 2700 }, { expiryDate: '2026-01-20', quantity: 100 }, { expiryDate: null, quantity: 1500 }] },
    { productId: 'chicken', productName: 'Filé de frango', baseUnit: 'g', controlMode: 'package', quantity: 1200, storageType: 'refrigerated', packages: [{ code: 'JG-000117', quantity: 800, expiryDate: '2026-12-01', presentation: 'Porção 800 g' }] },
  ]; }
  async openT09(): Promise<void> {
    this.screen.set('t09'); this.t09State.set('loading'); this.t09Error.set(undefined); this.t09Query.set(''); this.t09Package.set(undefined); this.t09Picking.set(false);
    if (this.fixture()) { this.t09Locations.set(this.fixtureT09Locations()); this.t09Location.set(this.fixtureT09Locations()[0]); this.t09Products.set(this.fixtureT09Products()); this.t09State.set('ok'); return; }
    try {
      const me = await fetch(`${this.apiBase}/terminal/me`, { cache: 'no-store', redirect: 'error' });
      if (!me.ok) throw new Error(me.status === 503 ? 'unavailable' : 'network');
      const data = await me.json() as { defaultLocationId?: string; defaultLocationName?: string; defaultLocationType?: string; defaultLocation?: T09Location; locations?: readonly T09Location[] };
      const locations: T09Location[] = (data.locations ?? (data.defaultLocation || data.defaultLocationId ? [{ ...(data.defaultLocation ?? {}), id: data.defaultLocationId ?? data.defaultLocation?.id, name: data.defaultLocationName ?? data.defaultLocation?.name ?? 'Local padrão', storageType: data.defaultLocationType ?? data.defaultLocation?.storageType, isDefault: true, active: true }] : [])).reduce<T09Location[]>((result, item) => { if (item.id !== undefined && item.active !== false) result.push(item as T09Location); return result; }, []);
      this.t09Locations.set(locations);
      if (!locations.length) { this.t09Location.set(undefined); this.t09State.set('ok'); return; }
      const current = locations.find(item => (data.defaultLocationId !== undefined && item.id === data.defaultLocationId) || item.isDefault || (data.defaultLocation?.id !== undefined && item.id === data.defaultLocation.id));
      if (!current) { this.t09Location.set(undefined); this.t09Picking.set(false); return; }
      this.t09Location.set(current); await this.loadT09Stock(current);
    } catch (error) { this.t09Error.set(error instanceof Error && error.message === 'unavailable' ? 'unavailable' : 'network'); this.t09State.set(this.t09Error()!); this.online.set(this.t09Error() !== 'network'); }
  }
  async loadT09Stock(location: T09Location, query = this.t09Query()): Promise<void> {
    this.t09Location.set(location); this.t09State.set('loading'); this.t09Error.set(undefined);
    if (this.fixture()) { const normalized = this.t09Text(query); const products = this.fixtureT09Products().filter(item => !normalized || this.t09Text(item.productName).includes(normalized) || item.packages?.some(pkg => this.t09Text(pkg.code).includes(normalized))); this.t09Products.set(products); this.t09State.set(products.length ? 'ok' : 'empty'); return; }
    try { const response = await fetch(`${this.apiBase}/terminal/stock/locations/${encodeURIComponent(String(location.id))}?q=${encodeURIComponent(query)}`, { cache: 'no-store', redirect: 'error' }); if (!response.ok) throw new Error(response.status === 503 ? 'unavailable' : 'network'); const data = await response.json() as { items?: readonly T09Product[] }; const items = await Promise.all((data.items ?? []).map(async item => { if (item.lots || item.packages) return item; try { const detail = await fetch(`${this.apiBase}/terminal/stock/products/${encodeURIComponent(item.productId)}`, { cache: 'no-store', redirect: 'error' }); if (!detail.ok) return item; const stock = await detail.json() as { lots?: readonly T09Lot[]; packages?: readonly T09Package[] }; return { ...item, lots: (stock.lots ?? []).filter(lot => (lot as T09Lot & { locationId?: string }).locationId === String(location.id)), packages: (stock.packages ?? []).filter(pkg => (pkg as T09Package & { locationId?: string }).locationId === String(location.id)) }; } catch { return item; } })); this.t09Products.set(items); this.t09State.set(items.length ? 'ok' : 'empty'); }
    catch (error) { this.t09Error.set(error instanceof Error && error.message === 'unavailable' ? 'unavailable' : 'network'); this.t09State.set(this.t09Error()!); this.online.set(this.t09Error() !== 'network'); }
  }
  t09Text(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim(); }
  t09IsExpired(expiryDate: string | null | undefined): boolean {
    if (!expiryDate) return false;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return expiryDate < today;
  }
  t09Search(value: string): void { this.t09Query.set(value); void this.loadT09Stock(this.t09Location()!, value); }
  t09ChooseLocation(location: T09Location): void { this.t09Picking.set(false); void this.loadT09Stock(location); }
  async t09OpenPackage(pkg: T09Package): Promise<void> { if (this.fixture()) { const product = this.t09Products().find(item => item.packages?.some(itemPackage => itemPackage.code === pkg.code)); this.t09Package.set({ ...pkg, product: { name: product?.productName, baseUnit: product?.baseUnit }, location: { name: this.t09Location()?.name }, lastMovementAt: pkg.receivedAt }); this.screen.set('t09'); return; } try { const response = await fetch(`${this.apiBase}/terminal/stock/packages/${encodeURIComponent(pkg.code)}`, { cache: 'no-store', redirect: 'error' }); if (!response.ok) throw new Error(); this.t09Package.set(await response.json() as T09PackageDetail); } catch { this.t09Error.set('network'); return; } }
  t09Reprint(): void { const code = this.t09Package()?.code; if (code) { this.t11Code.set(code); this.screen.set('t11'); } }
  async openT07(): Promise<void> {
    this.screen.set('t07'); this.t07State.set('loading'); this.t07SelectedDestination.set(undefined); this.t07Items.set([]); this.t07Item.set(undefined); this.t07Message.set(undefined); this.t07OperationId.set(''); this.t07SuccessEmployee.set(undefined);
    if (this.fixture()) {
      this.t07Destinations.set([{ id: 3, name: 'Buffet do dia' }, { id: 1, name: 'Cozinha' }, { id: 4, name: 'Delivery' }, { id: 5, name: 'Eventos' }].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
      this.t07State.set('destination'); return;
    }
    try {
      const response = await fetch(`${this.apiBase}/terminal/stock/destinations`, { cache: 'no-store', redirect: 'error' });
      if (!response.ok) throw new Error('destinations');
      const data = await response.json() as { items?: readonly { id: string | number; name: string }[] };
      this.t07Destinations.set((data.items ?? []).filter(item => (item as { active?: boolean }).active !== false).slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))); this.t07State.set('destination');
    } catch { this.t07State.set('error'); }
  }
  t07SelectDestination(destination: { id: string | number; name: string }): void { this.t07SelectedDestination.set(destination); this.t07State.set('empty'); this.t07Message.set(undefined); }
  t07Locations(): readonly T06Location[] { return [{ id: 'cold', name: 'Câmara fria', storageType: 'refrigerated', isDefault: true }, { id: 'dry', name: 'Estoque seco', storageType: 'dry' }]; }
  t07Format(value: number): string { return value.toLocaleString('pt-BR'); }
  t07StatusLabel(status = ''): string { return status === 'withdrawn' ? 'Retirada' : status === 'discarded' ? 'Descartada' : status === 'adjusted_out' ? 'Baixada' : status; }
  t07FixtureBulk(code: string): T07Item | undefined { if (code === '2000001000014') return { id: this.t06Id(), productId: '1', productName: 'Creme de leite', baseUnit: 'g', type: 'bulk', quantity: 1, requested: 5400, applied: 5400, shortfall: 0, presentation: 'Caixinha 200 g', equivalence: '1 unidade × 200 g = 200 g', location: { id: 'cold', name: 'Câmara fria', quantity: 9000 } }; return undefined; }
  t07FixturePackage(code: string): T07Item | undefined { if (code === 'JG-000117') return { id: this.t06Id(), productId: 'chicken', productName: 'Filé de frango', baseUnit: 'g', type: 'package', quantity: 800, requested: 800, applied: 800, shortfall: 0, presentation: 'Porção 800 g', location: { id: 'cold', name: 'Câmara fria', quantity: 800 }, packageCode: code }; return undefined; }
  async t07Lookup(value: string): Promise<void> {
    const raw = value.trim(); if (!raw) return; this.t07Message.set(undefined);
    const looksPackage = /^jg[- ]/i.test(raw);
    if (this.fixture()) { const item = looksPackage ? this.t07FixturePackage(raw.toUpperCase().replace(' ', '-')) : this.t07FixtureBulk(raw.replace(/[\s-]/g, '')); if (!item) { this.t07Message.set(looksPackage ? 'pkg-unknown' : 'unknown'); return; } if (item.type === 'package' && this.t07Items().some(row => row.packageCode === item.packageCode)) { this.t07Message.set('pkg-dup'); return; } this.t07Item.set(item); this.t07State.set('item'); return; }
    try {
      if (looksPackage) {
        const response = await fetch(`${this.apiBase}/terminal/stock/packages/${encodeURIComponent(raw)}`, { cache: 'no-store', redirect: 'error' });
        if (response.status === 503) { this.t07Message.set('unavailable'); return; }
        if (response.status === 404) { this.t07Message.set('pkg-unknown'); return; }
        if (!response.ok) throw new Error('package');
        const data = await response.json() as T09PackageDetail & { status?: string; product?: { id?: string; name?: string; baseUnit?: string }; quantity: number; location?: { id?: string | number; name?: string; quantity?: number } };
        if (data.status !== 'in_stock') { this.t07Item.set({ id: this.t06Id(), productId: data.product?.id ?? '', productName: data.product?.name ?? '', baseUnit: data.product?.baseUnit ?? '', type: 'package', quantity: data.quantity, requested: data.quantity, applied: 0, shortfall: 0, location: { id: data.location?.id ?? '', name: data.location?.name ?? '', quantity: data.quantity }, packageCode: data.code, packageStatus: data.status, lastMovementAt: data.lastMovementAt }); this.t07Message.set('pkg-out'); return; }
        if (this.t07Items().some(row => row.packageCode === data.code)) { this.t07Message.set('pkg-dup'); return; }
        this.t07Item.set({ id: this.t06Id(), productId: data.product?.id ?? '', productName: data.product?.name ?? '', baseUnit: data.product?.baseUnit ?? '', type: 'package', quantity: data.quantity, requested: data.quantity, applied: data.quantity, shortfall: 0, presentation: data.presentation, location: { id: data.location?.id ?? '', name: data.location?.name ?? '', quantity: data.quantity }, packageCode: data.code }); this.t07State.set('item'); return;
      }
      const normalized = raw.replace(/[\s-]/g, ''); if (!this.t04CheckDigit(normalized)) { this.t07Message.set('invalid'); return; }
      const lookup = await fetch(`${this.apiBase}/terminal/catalog/lookup?code=${encodeURIComponent(normalized)}`, { cache: 'no-store', redirect: 'error' }); if (lookup.status === 503) { this.t07Message.set('unavailable'); return; } if (!lookup.ok) throw new Error('lookup'); const result = await lookup.json() as LookupResult; if (result.status !== 'found' || !result.product || !result.presentation) { this.t07Message.set('unknown'); return; }
      const stock = await fetch(`${this.apiBase}/terminal/stock/products/${encodeURIComponent(result.product.id)}`, { cache: 'no-store', redirect: 'error' }); if (stock.status === 503) { this.t07Message.set('unavailable'); return; } if (!stock.ok) throw new Error('stock'); const data = await stock.json() as ProductStock & { locations?: readonly StockLocation[] }; const location = (data.locations ?? []).find(place => place.quantity > 0) ?? (data.locations ?? [])[0]; if (!location) { this.t07Message.set('unknown'); return; }
      this.t07Item.set({ id: this.t06Id(), productId: result.product.id, productName: result.product.name, baseUnit: result.product.baseUnit, type: 'bulk', quantity: 1, requested: result.presentation.baseQuantity ?? result.presentation.defaultContent ?? 1, applied: 0, shortfall: 0, presentation: result.presentation.description, equivalence: `${result.presentation.description} · ${result.presentation.baseQuantity ?? result.presentation.defaultContent ?? 1} ${result.product.baseUnit}`, location: { id: location.id ?? '', name: location.name, quantity: location.quantity } }); this.t07State.set('item');
    } catch { this.t07Message.set('network'); this.online.set(false); }
  }
  t07SetQuantity(value: string): void { const item = this.t07Item(); if (item) { const count = Number(value); const unit = item.requested / Math.max(item.quantity, 1); this.t07Item.set({ ...item, quantity: Number.isFinite(count) ? count : 0, requested: Number.isFinite(count) ? count * unit : 0 }); } }
  t07Shortfall(item = this.t07Item()): number { if (!item || item.type !== 'bulk') return 0; return Math.max(0, item.requested - this.t07Available(item)); }
  t07AddItem(): void { const item = this.t07Item(); if (!item || item.quantity <= 0) return; const available = this.t07Available(item); const shortfall = this.t07Shortfall(item); this.t07Items.update(items => [...items, { ...item, applied: Math.min(item.requested, available), shortfall }]); this.t07Item.set(undefined); this.t07Message.set(undefined); this.t07State.set('empty'); }
  t07RemoveItem(id: string): void { this.t07Items.update(items => items.filter(item => item.id !== id)); }
  t07Available(item: T07Item): number { return Math.max(0, item.location.quantity - this.t07Items().filter(row => row.type === 'bulk' && row.productId === item.productId && row.location.id === item.location.id).reduce((sum, row) => sum + row.requested, 0)); }
  t07Review(): void { if (this.t07Items().length) this.t07State.set('review'); }
  t07ShortfallCount(): number { return this.t07Items().filter(item => item.shortfall > 0).length; }
  t07Back(): void { if (this.t07State() === 'item') { this.t07Item.set(undefined); this.t07State.set('empty'); } else if (this.t07State() === 'review') this.t07State.set('empty'); else this.openT07(); }
  async t07Prepare(): Promise<void> { if (!this.t07Items().length) return; if (this.fixture()) { this.t07OperationId.set('t07-demo-operation'); this.t02Mode.set('operation'); await this.openT02(); return; } try { const command = { kind: 'stock_withdrawal', v: 1, destinationId: this.t07SelectedDestination()?.id, items: this.t07Items().map(item => item.type === 'package' ? { packageCode: item.packageCode } : { productId: item.productId, presentationId: undefined, requestedQuantity: item.requested, locationId: item.location.id }) }; const response = await fetch(`${this.apiBase}/terminal/operations/prepare`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'jg_stock_withdrawal', command }), cache: 'no-store', redirect: 'error' }); if (!response.ok) throw new Error('prepare'); const data = await response.json() as { operationId?: string; id?: string }; this.t07OperationId.set(data.operationId ?? data.id ?? ''); this.t02Mode.set('operation'); await this.openT02(); } catch { this.t07Message.set('network'); } }
  t07OperationDescription(): string { return `Retirada · ${this.t07Items().length} ${this.t07Items().length === 1 ? 'item' : 'itens'} · destino ${this.t07SelectedDestination()?.name ?? ''}`; }
  async t07ConfirmPin(): Promise<void> { if (this.t03Confirming() || this.pin().length !== 4 || !this.t03Employee()) return; const entered = this.pin(); this.clearPin(); this.t03Confirming.set(true); this.t03Message.set(undefined); try { let response: Response; if (this.fixture()) response = new Response(JSON.stringify({ ok: entered === '1234' }), { status: 200 }); else response = await fetch(`${this.apiBase}/terminal/operations/confirm`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operationId: this.t07OperationId(), employeeId: String(this.t03Employee()?.id), pin: entered }), cache: 'no-store', redirect: 'error' }); const data = await response.json() as { ok?: boolean; reason?: string }; if (response.ok && data.ok) { this.t07SuccessEmployee.set(this.t03Employee()); this.t07State.set('success'); return; } this.t03Message.set(data.reason === 'unavailable' || response.status === 503 ? 'unavailable' : 'denied'); } catch { this.online.set(false); this.t03Message.set('network'); } finally { this.t03Confirming.set(false); } }
  openT04Search(): void { this.screen.set('t04'); this.t04Step.set('search'); this.t04Message.set(undefined); this.t04Query.set(''); this.t04Results.set([]); }
  t04Normalize(value: string): string { return value.trim().replace(/[\s-]/g, ''); }
  t04Text(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR'); }
  t04IsCode(value: string): boolean { return /^\S*[0-9]\S*$/.test(value.trim()); }
  t04Symbology(value: string): string {
    const length = this.t04Normalize(value).length;
    return length === 8 ? 'EAN-8' : length === 12 ? 'UPC-A' : length === 13 ? 'EAN-13' : length === 14 ? 'GTIN-14' : 'Outro';
  }
  t04CheckDigit(value: string): boolean {
    const code = this.t04Normalize(value);
    if (![8, 12, 13, 14].includes(code.length) || !/^\d+$/.test(code)) return true;
    let sum = 0;
    for (let index = code.length - 2, weight = 3; index >= 0; index--, weight = weight === 3 ? 1 : 3) sum += Number(code[index]) * weight;
    return (10 - (sum % 10)) % 10 === Number(code.at(-1));
  }
  async onT04Input(value: string): Promise<void> {
    this.t04Query.set(value); this.t04Message.set(undefined);
    if (this.t04IsCode(value) || value.trim().length < 2) { this.t04Results.set([]); return; }
    const query = value.trim();
    if (this.fixture()) {
      const normalized = this.t04Text(query);
      this.t04Results.set(fixtureProducts.filter(item => item.active && normalized.split(/\s+/).every(word => this.t04Text(item.name).includes(word))).map(item => ({ id: item.id, name: item.name, baseUnit: item.baseUnit, controlMode: item.controlMode, storageType: item.storageType })));
      return;
    }
    try {
      const response = await fetch(`${this.apiBase}/terminal/catalog/search?q=${encodeURIComponent(query)}`, { cache: 'no-store', redirect: 'error' });
      if (!response.ok) throw new Error('search');
      const data = await response.json() as { items?: readonly LookupProduct[] };
      this.t04Results.set((data.items ?? []).filter(item => item && item.active !== false));
    } catch { this.t04Results.set([]); }
  }
  async t04SelectProduct(product: LookupProduct): Promise<void> {
    this.t04Product.set(product); this.t04Step.set('product'); this.t04Presentations.set([]); this.t04Stock.set(undefined);
    if (this.fixture()) { this.t04Presentations.set(this.fixturePresentations(product)); this.t04Stock.set(this.fixtureStock(product)); return; }
    try {
      const response = await fetch(`${this.apiBase}/terminal/catalog/products/${encodeURIComponent(product.id)}/presentations`, { cache: 'no-store', redirect: 'error' });
      if (response.ok) this.t04Presentations.set((await response.json() as { items?: readonly LookupPresentation[] }).items ?? []);
    } catch { /* the product remains useful even if presentation details are unavailable */ }
    await this.loadT04Stock(product.id);
  }
  fixtureStock(product: LookupProduct): ProductStock {
    if (product.id === '5') return { totalQuantity: 0, locations: [] };
    if (product.id === '1') return { totalQuantity: 1200, locations: [{ id: 'cold', name: 'Câmara fria', quantity: 800 }, { id: 'dry', name: 'Estoque seco', quantity: 400 }] };
    return { totalQuantity: 0, locations: [] };
  }
  async loadT04Stock(productId: string): Promise<void> {
    try {
      const response = await fetch(`${this.apiBase}/terminal/stock/products/${encodeURIComponent(productId)}`, { cache: 'no-store', redirect: 'error' });
      if (!response.ok) return;
      const data = await response.json() as { totalQuantity?: number; locations?: readonly StockLocation[] };
      this.t04Stock.set({ totalQuantity: Number(data.totalQuantity ?? 0), locations: (data.locations ?? []).map(location => ({ ...location, quantity: Number(location.quantity ?? 0) })) });
    } catch { /* stock remains empty while the catalog result stays usable */ }
  }
  fixturePresentations(product: LookupProduct): readonly LookupPresentation[] {
    if (product.id !== '1') return [{ id: `${product.id}-unit`, kind: 'unit', description: 'Embalagem', brand: null, defaultContent: product.baseUnit === 'un' ? null : 500, containedQuantity: null, baseQuantity: product.baseUnit === 'un' ? null : 500 }];
    return [{ id: 'pres-creme-unit', kind: 'unit', description: 'Caixinha 200 g', brand: 'Vale Bom', defaultContent: 200, containedQuantity: null, baseQuantity: 200 }, { id: 'pres-creme-pack', kind: 'pack', description: 'Caixa com 27', brand: 'Vale Bom', defaultContent: null, containedQuantity: 27, baseQuantity: 5400, containedPresentation: { name: 'Caixinha 200 g', content: 200 } }];
  }
  async t04Submit(): Promise<void> {
    if (this.t04Busy()) return;
    const raw = this.t04Query().trim();
    if (!raw) { this.t04Message.set('empty'); return; }
    if (!this.t04IsCode(raw)) { if (this.t04Results().length === 1) await this.t04SelectProduct(this.t04Results()[0]); return; }
    const code = this.t04Normalize(raw); this.t04Code.set(code);
    const symbology = this.t04Symbology(code);
    if (this.t04CodeType() !== 'other' && symbology !== 'Outro' && !this.t04CheckDigit(code)) { this.t04Message.set('invalid'); return; }
    if (this.t04CodeType() !== 'other' && symbology !== 'Outro' && ![8, 12, 13, 14].includes(code.length)) { this.t04Message.set('length'); return; }
    this.t04Busy.set(true); this.t04Message.set(undefined);
    try {
      let response: Response;
      if (this.fixture()) {
        const fixtureProduct = code === '2000001000014' ? { id: '1', name: 'Creme de leite', baseUnit: 'g' as const, controlMode: 'bulk', storageType: 'dry' as const } : code === '12000001000011' ? { id: '1', name: 'Creme de leite', baseUnit: 'g' as const, controlMode: 'bulk', storageType: 'dry' as const } : undefined;
        const fixturePresentation = code === '2000001000014' ? this.fixturePresentations(fixtureProduct!)[0] : code === '12000001000011' ? this.fixturePresentations(fixtureProduct!)[1] : undefined;
        response = new Response(JSON.stringify(fixtureProduct && fixturePresentation ? { status: 'found', product: fixtureProduct, presentation: fixturePresentation } : { status: 'not_found' }), { status: 200 });
      }
      else response = await fetch(`${this.apiBase}/terminal/catalog/lookup?code=${encodeURIComponent(code)}`, { cache: 'no-store', redirect: 'error' });
      if (response.status === 503) { this.t04Message.set('unavailable'); return; }
      if (!response.ok) throw new Error('lookup');
      const result = await response.json() as LookupResult;
      if (result.status === 'found' && result.product && result.presentation) { this.t04Product.set(result.product); this.t04Presentation.set(result.presentation); this.t04Step.set('found'); if (this.fixture()) this.t04Stock.set(this.fixtureStock(result.product)); else await this.loadT04Stock(result.product.id); }
      else this.t04Step.set('not-found');
    } catch { this.t04Message.set('network'); }
    finally { this.t04Busy.set(false); }
  }
  t04ScannerMode(mode: BarcodeScannerMode): void { if (mode === 'camera') this.t04CameraState.set('requesting'); else if (mode === 'denied' || mode === 'unavailable') this.t04CameraState.set(mode); }
  t04CameraStateChange(state: 'requesting' | 'scanning'): void { this.t04CameraState.set(state); }
  t04RetryCamera(): void { this.t04CameraState.set('requesting'); this.screen.set('camera'); }
  t04ScannerCode(value: string): void { this.t04Query.set(value); void this.t04Submit(); }
  t04OpenCamera(): void { this.t04CameraState.set('requesting'); this.screen.set('camera'); }
  t04Again(): void { this.screen.set('t04'); this.t04Step.set('search'); this.t04Query.set(''); this.t04Code.set(''); this.t04Message.set(undefined); this.t04Product.set(undefined); this.t04Presentation.set(undefined); this.t04Stock.set(undefined); }
  t04Link(): void {
    this.t05Code.set(this.t04Code()); this.t05Step.set('search'); this.t05Query.set(''); this.t05Results.set([]);
    this.t05Product.set(undefined); this.t05Presentations.set([]); this.t05Presentation.set(undefined);
    this.t05OperationId.set(''); this.t05ConflictOwner.set(''); this.t05Success.set(false); this.screen.set('t05');
  }
  t05Text(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR'); }
  async onT05Input(value: string): Promise<void> {
    this.t05Query.set(value);
    if (value.trim().length < 2) { this.t05Results.set([]); return; }
    const query = value.trim();
    if (this.fixture()) {
      const normalized = this.t05Text(query);
      this.t05Results.set(fixtureProducts.filter(item => item.active && normalized.split(/\s+/).every(word => this.t05Text(item.name).includes(word))).map(item => ({ id: item.id, name: item.name, baseUnit: item.baseUnit, controlMode: item.controlMode, storageType: item.storageType })));
      return;
    }
    try {
      const response = await fetch(`${this.apiBase}/terminal/catalog/search?q=${encodeURIComponent(query)}`, { cache: 'no-store', redirect: 'error' });
      const data = await response.json() as { items?: readonly LookupProduct[] };
      this.t05Results.set(response.ok ? (data.items ?? []).filter(item => item && item.active !== false) : []);
    } catch { this.t05Results.set([]); }
  }
  async t05SelectProduct(product: LookupProduct): Promise<void> {
    this.t05Product.set(product); this.t05Step.set('presentation'); this.t05Presentations.set([]);
    if (this.fixture()) {
      this.t05Presentations.set(this.fixturePresentations(product).map((item, index) => ({ ...item, active: true, linkedCodeCount: index === 0 ? 2 : 0 })));
      return;
    }
    try {
      const response = await fetch(`${this.apiBase}/terminal/catalog/products/${encodeURIComponent(product.id)}/presentations`, { cache: 'no-store', redirect: 'error' });
      const data = await response.json() as { items?: readonly (LookupPresentation & { active?: boolean; linkedCodeCount?: number; codeCount?: number; barcodeCount?: number })[] };
      this.t05Presentations.set(response.ok ? (data.items ?? []).filter(item => item.active !== false).map(item => ({ ...item, linkedCodeCount: item.linkedCodeCount ?? item.codeCount ?? item.barcodeCount ?? 0 })) : []);
    } catch { this.t05Presentations.set([]); }
  }
  t05SelectPresentation(presentation: LookupPresentation & { active?: boolean; linkedCodeCount?: number }): void { this.t05Presentation.set(presentation); this.t05Step.set('review'); }
  t05Back(): void {
    if (this.t05Step() === 'search') { this.t04Step.set('not-found'); this.screen.set('t04'); return; }
    if (this.t05Step() === 'presentation') { this.t05Step.set('search'); return; }
    if (this.t05Step() === 'review') { this.t05Step.set('presentation'); return; }
    if (this.t05Step() === 'identify') { this.t05Step.set('review'); return; }
    if (this.t05Step() === 'pin') { this.t05Step.set('review'); this.clearPin(); this.t03Employee.set(undefined); this.selectedEmployee.set(undefined); return; }
    this.t05Step.set('review');
  }
  async t05Continue(): Promise<void> {
    const product = this.t05Product(), presentation = this.t05Presentation();
    if (!product || !presentation) return;
    if (this.fixture()) { this.t05OperationId.set('t05-demo-operation'); this.t05Step.set('identify'); await this.loadT05Employees(); this.screen.set('t02'); return; }
    try {
      const response = await fetch(`${this.apiBase}/terminal/operations/prepare`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'jg_catalog_link_barcode', command: { kind: 'catalog_link_barcode', v: 1, code: this.t05Code(), symbology: this.t04Symbology(this.t05Code()).toLowerCase(), presentationId: presentation.id } }), cache: 'no-store', redirect: 'error' });
      if (!response.ok) throw new Error('prepare');
      const data = await response.json() as { operationId?: string; id?: string };
      this.t05OperationId.set(data.operationId ?? data.id ?? ''); this.t05Step.set('identify'); await this.loadT05Employees(); this.screen.set('t02');
    } catch { this.t05Step.set('review'); }
  }
  async loadT05Employees(): Promise<void> {
    this.t02Mode.set('link'); this.t02State.set('loading'); this.employees.set([]); this.selectedEmployee.set(undefined); this.t03Employee.set(undefined);
    if (this.fixture()) { this.employees.set(fixtures.employees); this.t02State.set('ready'); return; }
    try { const response = await fetch(`${this.apiBase}/terminal/employees`, { cache: 'no-store', redirect: 'error' }); const data = await response.json() as { items?: readonly Employee[] }; this.employees.set(data.items ?? []); this.t02State.set('ready'); }
    catch { this.t02Error.set('network'); this.t02State.set('error'); }
  }
  t05EligibleEmployees(): readonly Employee[] { return this.employees().filter(employee => employee.active !== false && (employee.roles?.some(role => ['operator', 'stock_manager', 'administrator'].includes(role)) ?? false)).sort((a, b) => this.employeeName(a).localeCompare(this.employeeName(b), 'pt-BR')); }
  t05SelectEmployee(employee: Employee): void { this.pinNotice.set(undefined); if (!employee.hasPin) { this.selectedEmployee.set(undefined); this.pinNotice.set(employee); return; } this.selectedEmployee.set(this.selectedEmployee()?.id === employee.id ? undefined : employee); }
  t05ContinueEmployee(): void { const employee = this.selectedEmployee(); if (employee) { this.t03Employee.set(employee); this.t05Step.set('pin'); this.clearPin(); this.t03Message.set(undefined); this.screen.set('t05'); } }
  t05OperationName(): string { return 'Vincular código de barras'; }
  t05OperationDescription(): string { return `${this.t05Code()} → ${this.t05Product()?.name ?? ''} · ${this.t05Presentation()?.description ?? ''}`; }
  t05Done(): void { this.t04Again(); }
  async t05Check(): Promise<void> {
    this.screen.set('t04'); this.t04Code.set(this.t05Code());
    if (this.fixture()) { this.t04Product.set(this.t05Product()); this.t04Presentation.set(this.t05Presentation()); this.t04Step.set('found'); return; }
    this.t04Step.set('search'); this.t04Query.set(this.t05Code()); await this.t04Submit();
  }
  async t05ConfirmPin(): Promise<void> {
    if (this.t03Confirming() || this.pin().length !== 4 || !this.t03Employee()) return;
    const pin = this.pin(); this.clearPin(); this.t03Confirming.set(true); this.t03Message.set(undefined);
    try {
      let response: Response;
      if (this.fixture()) response = new Response(JSON.stringify(pin === '1234' ? { ok: true } : { ok: false, reason: 'denied' }), { status: 200 });
      else response = await fetch(`${this.apiBase}/terminal/operations/confirm`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operationId: this.t05OperationId(), employeeId: String(this.t03Employee()?.id), pin }), cache: 'no-store', redirect: 'error' });
      const data = await response.json() as { ok?: boolean; reason?: string };
      if (response.ok && data.ok) { this.t05Success.set(true); this.t05Step.set('success'); return; }
      await this.t05CheckAfterDenied();
    } catch { this.online.set(false); this.t03Message.set('network'); }
    finally { this.t03Confirming.set(false); }
  }
  async t05CheckAfterDenied(): Promise<void> {
    if (this.fixture()) { this.t03Message.set('denied'); return; }
    try { const response = await fetch(`${this.apiBase}/terminal/catalog/lookup?code=${encodeURIComponent(this.t05Code())}`, { cache: 'no-store', redirect: 'error' }); const data = await response.json() as LookupResult & { owner?: string; linkedBy?: string }; if (response.ok && data.status === 'found' && data.product && data.presentation) { this.t05ConflictOwner.set(`${data.product.name} · ${data.presentation.brand ? data.presentation.brand + ' · ' : ''}${data.presentation.description}`); this.t05Step.set('conflict'); } else this.t03Message.set('denied'); }
    catch { this.t03Message.set('network'); }
  }
  async openT02(): Promise<void> {
    this.t02Mode.set('operation');
    this.screen.set('t02'); this.t02State.set('loading'); this.t02Error.set(undefined); this.employeeQuery.set('');
    this.selectedEmployee.set(undefined); this.pinNotice.set(undefined);
    if (this.fixture()) {
      this.employees.set(fixtures.employees);
      this.t02State.set((this.t06OperationId() || this.t07OperationId() ? this.eligibleStockEmployees() : this.eligibleEmployees()).length ? 'ready' : 'empty');
      return;
    }
    try {
      const response = await fetch(`${this.apiBase}/terminal/employees`, { cache: 'no-store', redirect: 'error' });
      if (!response.ok) { this.online.set(true); this.t02Error.set('unavailable'); this.t02State.set('error'); return; }
      const data = await response.json() as { items?: readonly Employee[] };
      if (!Array.isArray(data.items)) throw new Error('Invalid employee data');
      this.employees.set(data.items); this.t02State.set((this.t06OperationId() || this.t07OperationId() ? this.eligibleStockEmployees() : this.eligibleEmployees()).length ? 'ready' : 'empty');
    } catch { this.online.set(false); this.t02Error.set('network'); this.t02State.set('error'); }
  }
  eligibleEmployees(): readonly Employee[] {
    return this.employees().filter(employee => employee.active !== false && (employee.roles?.includes('operator') ?? true))
      .sort((a, b) => this.employeeName(a).localeCompare(this.employeeName(b), 'pt-BR'));
  }
  eligibleStockEmployees(): readonly Employee[] {
    return this.employees().filter(employee => employee.active !== false && (employee.roles?.some(role => ['operator', 'stock_manager', 'administrator'].includes(role)) ?? false))
      .sort((a, b) => this.employeeName(a).localeCompare(this.employeeName(b), 'pt-BR'));
  }
  employeeName(employee: Employee): string { return employee.displayName ?? employee.name ?? ''; }
  visibleEmployees(): readonly Employee[] {
    const query = this.employeeQuery().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
    const source = this.t02Mode() === 'link' ? this.t05EligibleEmployees() : (this.t06OperationId() || this.t07OperationId() ? this.eligibleStockEmployees() : this.eligibleEmployees());
    if (!query) return source;
    return source.filter(employee => this.employeeName(employee).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').includes(query));
  }
  selectEmployee(employee: Employee): void {
    this.pinNotice.set(undefined);
    if (!employee.hasPin) { this.selectedEmployee.set(undefined); this.pinNotice.set(employee); return; }
    this.selectedEmployee.set(this.selectedEmployee()?.id === employee.id ? undefined : employee);
  }
  continueEmployee(): void { const employee = this.selectedEmployee(); if (employee) { this.t03Employee.set(employee); if (this.t06OperationId()) { this.t06State.set('pin'); this.clearPin(); this.t03Message.set(undefined); this.screen.set('t06'); } else if (this.t07OperationId()) { this.t07State.set('pin'); this.clearPin(); this.t03Message.set(undefined); this.screen.set('t07'); } else this.screen.set('t03'); } }
  leaveT03(): void { this.clearPin(); this.t03Employee.set(undefined); this.selectedEmployee.set(undefined); this.t03Message.set(undefined); this.t03Success.set(false); this.t03Confirming.set(false); this.screen.set('t02'); }
  addPinDigit(digit: string): void {
    if (this.t03Confirming() || this.t03Success() || this.pin().length >= 4 || !/^[0-9]$/.test(digit)) return;
    this.pin.update(value => value + digit);
    this.t03Message.set(undefined);
  }
  removePinDigit(): void { if (!this.t03Confirming() && !this.t03Success()) this.pin.update(value => value.slice(0, -1)); }
  clearPin(): void { this.pin.set(''); }
  pinFilled(): number { return this.t03Confirming() ? 4 : this.pin().length; }
  async confirmPin(): Promise<void> {
    if (this.t03Confirming() || this.t03Success() || this.pin().length !== 4) return;
    const employee = this.t03Employee();
    if (!employee) return;
    const pin = this.pin();
    this.clearPin();
    this.t03Message.set(undefined);
    this.t03Confirming.set(true);
    try {
      let response: Response;
      if (this.fixture()) {
        response = new Response(JSON.stringify(pin === '1234' ? { ok: true, operationId: this.t03Operation.id } : { ok: false, reason: 'denied' }), { status: 200 });
      } else {
        response = await fetch(`${this.apiBase}/terminal/operations/confirm`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ operationId: this.t03Operation.id, employeeId: String(employee.id), pin }), cache: 'no-store', redirect: 'error',
        });
      }
      const data = await response.json() as { ok?: boolean; reason?: string };
      if (response.ok && data.ok) { this.t03Success.set(true); return; }
      this.t03Message.set(data.reason === 'unavailable' ? 'unavailable' : 'denied');
    } catch { this.online.set(false); this.t03Message.set('network'); }
    finally { this.t03Confirming.set(false); }
  }
  @HostListener('document:keydown', ['$event'])
  onTerminalKey(event: KeyboardEvent): void {
    if (this.screen() !== 't03' && !(this.screen() === 't05' && this.t05Step() === 'pin') && !(this.screen() === 't06' && this.t06State() === 'pin') && !(this.screen() === 't07' && this.t07State() === 'pin') || this.t03Success() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (/^[0-9]$/.test(event.key)) { event.preventDefault(); this.addPinDigit(event.key); }
    else if (event.key === 'Backspace') { event.preventDefault(); this.removePinDigit(); }
    else if (event.key === 'Enter' && this.pin().length === 4) { event.preventDefault(); void (this.screen() === 't05' ? this.t05ConfirmPin() : this.screen() === 't06' ? this.t06ConfirmPin() : this.screen() === 't07' ? this.t07ConfirmPin() : this.confirmPin()); }
  }
  async keySubmit(event: Event): Promise<void> { event.preventDefault(); await this.submit(); }
}
