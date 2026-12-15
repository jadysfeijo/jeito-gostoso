import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { Badge, Icon } from './ui';

type RefKind = 'category' | 'brand' | 'location' | 'destination';
type StorageType = 'dry' | 'refrigerated' | 'frozen';
interface RefItem { id: string; name: string; active: boolean; productCount?: number; presentationCount?: number; withdrawalCount?: number; storageType?: StorageType; terminalCount?: number; }
const storageLabels: Record<StorageType, string> = { dry: 'Seco', refrigerated: 'Refrigerado', frozen: 'Congelado' };
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
const fixtureCategories: RefItem[] = [
  { id: 'cat-1', name: 'Bebidas', active: true, productCount: 2 }, { id: 'cat-2', name: 'Carnes', active: true, productCount: 2 }, { id: 'cat-3', name: 'Hortifrúti', active: true, productCount: 2 },
  { id: 'cat-4', name: 'Laticínios', active: true, productCount: 4 }, { id: 'cat-5', name: 'Mercearia', active: true, productCount: 6 }, { id: 'cat-6', name: 'Padaria', active: false, productCount: 0 },
];
const fixtureBrands: RefItem[] = [
  { id: 'brand-1', name: 'Dona Clara', active: true, presentationCount: 2 }, { id: 'brand-2', name: 'Itambé', active: true, presentationCount: 1 }, { id: 'brand-3', name: 'Piracanjuba', active: true, presentationCount: 1 },
  { id: 'brand-4', name: 'Vale Bom', active: true, presentationCount: 3 }, { id: 'brand-5', name: 'Sem marca', active: true, presentationCount: 0 }, { id: 'brand-6', name: 'Marca antiga', active: false, presentationCount: 0 },
];
const fixtureLocations: RefItem[] = [
  { id: 'loc-1', name: 'Câmara fria', active: true, storageType: 'refrigerated', terminalCount: 0 }, { id: 'loc-2', name: 'Congelador', active: true, storageType: 'frozen', terminalCount: 0 },
  { id: 'loc-3', name: 'Estoque seco', active: true, storageType: 'dry', terminalCount: 1 }, { id: 'loc-4', name: 'Freezer 1', active: true, storageType: 'frozen', terminalCount: 0 }, { id: 'loc-5', name: 'Despensa antiga', active: false, storageType: 'dry', terminalCount: 0 },
];
const fixtureDestinations: RefItem[] = [
  { id: 'destination-1', name: 'Buffet do dia', active: true, withdrawalCount: 1 }, { id: 'destination-2', name: 'Cozinha', active: true, withdrawalCount: 3 },
  { id: 'destination-3', name: 'Delivery', active: true, withdrawalCount: 0 }, { id: 'destination-4', name: 'Eventos', active: true, withdrawalCount: 0 },
  { id: 'destination-5', name: 'Produção', active: false, withdrawalCount: 2 },
];

@Component({ selector: 'jg-product-references', imports: [RouterLink, Badge, Icon], templateUrl: './product-references.html', styleUrl: './product-references.css' })
export class ProductReferences implements OnInit {
  readonly fixture = input(false); readonly sim = input('');
  readonly categories = signal<RefItem[]>([]); readonly brands = signal<RefItem[]>([]); readonly locations = signal<RefItem[]>([]); readonly destinations = signal<RefItem[]>([]);
  readonly configs = [{ kind: 'category', title: 'Categorias', plural: 'ativas' }, { kind: 'brand', title: 'Marcas', plural: 'ativas' }, { kind: 'location', title: 'Locais de armazenamento', plural: 'ativos' }, { kind: 'destination', title: 'Destinos de retirada', plural: 'ativos' }] as const;
  readonly state = signal<'loading' | 'ready' | 'error'>('loading'); readonly readOnly = signal(false); readonly editing = signal<string | null>(null);
  readonly error = signal<{ kind: RefKind; message: string } | null>(null); readonly confirmation = signal<(RefItem & { kind: RefKind }) | null>(null);
  readonly newNames = signal<Record<RefKind, string>>({ category: '', brand: '', location: '', destination: '' }); readonly newLocationType = signal<StorageType | ''>('');
  readonly drafts = signal<Record<string, { name: string; storageType?: StorageType }>>({}); private readonly auth = inject(AdminAuth);
  ngOnInit(): void { void this.load(); }
  private list(kind: RefKind): RefItem[] { return kind === 'category' ? this.categories() : kind === 'brand' ? this.brands() : kind === 'location' ? this.locations() : this.destinations(); }
  private setList(kind: RefKind, items: RefItem[]): void { (kind === 'category' ? this.categories : kind === 'brand' ? this.brands : kind === 'location' ? this.locations : this.destinations).set(this.sort(items)); }
  private sort(items: RefItem[]): RefItem[] { return [...items].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'pt-BR')); }
  private endpoint(kind: RefKind): string { return kind === 'destination' ? '/admin/stock/destinations' : `/admin/catalog/${kind === 'category' ? 'categories' : kind === 'brand' ? 'brands' : 'locations'}`; }
  async load(): Promise<void> {
    this.state.set('loading');
    if (this.fixture()) { const empty = this.sim() === 'empty'; this.setList('category', empty ? [] : fixtureCategories); this.setList('brand', empty ? [] : fixtureBrands); this.setList('location', empty ? [] : fixtureLocations); this.setList('destination', empty ? [] : fixtureDestinations); this.readOnly.set(this.sim() === 'noPerm'); this.state.set('ready'); return; }
    try { const token = await this.auth.accessToken(); if (!token) throw new Error('session');
      const kinds: RefKind[] = ['category', 'brand', 'location', 'destination']; const results = await Promise.all(kinds.map(async kind => { const response = await fetch(this.auth.apiBase + this.endpoint(kind), { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', redirect: 'error' }); if (response.status === 401) this.auth.expire(); if (response.status === 403) { this.readOnly.set(true); return []; } if (!response.ok) throw new Error('load'); const body = await response.json() as { items: RefItem[]; canManage?: boolean }; if (body.canManage === false) this.readOnly.set(true); return body.items; }));
      results.forEach((items, index) => this.setList(kinds[index], items)); this.state.set('ready');
    } catch { this.state.set('error'); }
  }
  nameFor(kind: RefKind): string { return this.newNames()[kind]; }
  activeCount(kind: RefKind): number { return this.list(kind).filter(item => item.active).length; }
  updateName(kind: RefKind, value: string): void { this.newNames.update(names => ({ ...names, [kind]: value })); }
  storageLabel(value?: StorageType): string { return value ? storageLabels[value] : ''; }
  private duplicate(kind: RefKind, name: string, except?: string): boolean { const value = normalize(name); return this.list(kind).some(item => item.active && item.id !== except && normalize(item.name) === value); }
  private message(kind: RefKind): string { return kind === 'category' ? 'Já existe uma categoria ativa com esse nome.' : kind === 'brand' ? 'Já existe uma marca ativa com esse nome.' : kind === 'location' ? 'Já existe um local ativo com esse nome.' : 'Já existe um destino ativo com esse nome.'; }
  async add(kind: RefKind): Promise<void> { const name = this.nameFor(kind).replace(/\s+/g, ' ').trim(); this.error.set(null); if (!name) { this.error.set({ kind, message: 'Informe um nome.' }); return; } if (this.duplicate(kind, name)) { this.error.set({ kind, message: this.message(kind) }); return; } const storageType = kind === 'location' ? this.newLocationType() : undefined; if (kind === 'location' && !storageType) { this.error.set({ kind, message: 'Escolha o tipo de armazenamento.' }); return; } const item: RefItem = { id: `fixture-${kind}-${Date.now()}`, name, active: true, storageType: storageType || undefined, terminalCount: 0, productCount: 0, presentationCount: 0, withdrawalCount: 0 }; if (!await this.mutate(kind, item.id, 'POST', { name, ...(storageType ? { storageType } : {}) })) return; this.setList(kind, [...this.list(kind), item]); this.updateName(kind, ''); document.querySelector<HTMLInputElement>(`[data-testid="cat-refs.${kind}-input"]`)?.focus(); }
  beginEdit(kind: RefKind, item: RefItem): void { this.editing.set(`${kind}:${item.id}`); this.drafts.update(d => ({ ...d, [`${kind}:${item.id}`]: { name: item.name, storageType: item.storageType } })); }
  draft(kind: RefKind, item: RefItem): { name: string; storageType?: StorageType } { return this.drafts()[`${kind}:${item.id}`] ?? { name: item.name, storageType: item.storageType }; }
  updateDraft(kind: RefKind, item: RefItem, patch: Partial<{ name: string; storageType: StorageType }>): void { const key = `${kind}:${item.id}`; this.drafts.update(d => ({ ...d, [key]: { ...this.draft(kind, item), ...patch } })); }
  async saveEdit(kind: RefKind, item: RefItem): Promise<void> { const draft = this.draft(kind, item); const name = draft.name.replace(/\s+/g, ' ').trim(); this.error.set(null); if (!name) { this.error.set({ kind, message: 'Informe um nome.' }); return; } if (this.duplicate(kind, name, item.id)) { this.error.set({ kind, message: this.message(kind) }); return; } if (!await this.mutate(kind, item.id, 'PATCH', { name, ...(draft.storageType ? { storageType: draft.storageType } : {}) })) return; this.setList(kind, this.list(kind).map(value => value.id === item.id ? { ...value, name, storageType: draft.storageType } : value)); this.editing.set(null); }
  askToggle(kind: RefKind, item: RefItem): void { if (item.active) this.confirmation.set({ ...item, kind }); else void this.toggle(kind, item); }
  async confirmToggle(): Promise<void> { const target = this.confirmation(); if (target) { this.confirmation.set(null); await this.toggle(target.kind, target); } }
  private async toggle(kind: RefKind, item: RefItem): Promise<void> {
    this.error.set(null);
    if (!await this.mutate(kind, item.id, 'PATCH', { active: !item.active })) return;
    this.setList(kind, this.list(kind).map(value => value.id === item.id ? { ...value, active: !value.active } : value));
  }
  private async mutate(kind: RefKind, id: string, method: string, body: object): Promise<boolean> { if (this.fixture()) return true; try { const token = await this.auth.accessToken(); const response = await fetch(`${this.auth.apiBase}${this.endpoint(kind)}${method === 'PATCH' ? `/${id}` : ''}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? ''}` }, body: JSON.stringify(body), cache: 'no-store', redirect: 'error' }); if (response.status === 401) this.auth.expire(); if (response.status === 403) this.readOnly.set(true); if (response.status === 409) this.error.set({ kind, message: this.message(kind) }); if (!response.ok) { if (response.status !== 409) this.error.set({ kind, message: 'Não foi possível salvar. Tente novamente.' }); return false; } return true; } catch { this.error.set({ kind, message: 'Não foi possível salvar. Tente novamente.' }); return false; } }
}
