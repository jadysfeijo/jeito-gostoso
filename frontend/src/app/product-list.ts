import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { categories, filterProducts, fixtureProducts, productPageSize, type ProductStock, type ProductSummary } from './product-list-model';
import { fixtureStock } from './stock-model';
import { Badge, Button, Icon } from './ui';

@Component({
  selector: 'jg-product-list', imports: [RouterLink, Badge, Button, Icon], templateUrl: './product-list.html', styleUrl: './product-list.css',
})
export class ProductList implements OnInit {
  readonly fixture = input.required<boolean>(); readonly sim = input('');
  readonly q = input(''); readonly cat = input(''); readonly stor = input(''); readonly st = input('');
  readonly query = signal(''); readonly category = signal(''); readonly mode = signal(''); readonly storage = signal(''); readonly status = signal('ativos'); readonly low = signal(false);
  readonly items = signal<readonly ProductSummary[]>([]); readonly state = signal<'loading' | 'ready' | 'error' | 'denied'>('loading');
  readonly canManage = signal(true); readonly page = signal(1);
  // Real mode lists the categories that the loaded products actually use; fixtures keep the demo set.
  readonly categories = computed(() => this.fixture() ? categories.map(c => ({ id: String(c.id), name: c.name as string }))
    : [...new Map(this.items().filter(i => i.categoryId && i.categoryName).map(i => [String(i.categoryId), { id: String(i.categoryId), name: i.categoryName as string }])).values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
  readonly results = computed(() => filterProducts(this.items(), { q: this.query(), category: this.category(), mode: this.mode(), storage: this.storage(), status: this.status(), low: this.low() }));
  readonly pages = computed(() => Math.max(1, Math.ceil(this.results().length / productPageSize)));
  readonly pageNumbers = computed(() => Array.from({ length: this.pages() }, (_, index) => index + 1));
  readonly pageEnd = computed(() => Math.min(this.page() * productPageSize, this.results().length));
  readonly visible = computed(() => this.results().slice((this.page() - 1) * productPageSize, this.page() * productPageSize));
  readonly hasFilters = computed(() => Boolean(this.query().trim() || this.category() || this.mode() || this.storage() || this.status() !== 'ativos' || this.low()));
  private readonly auth = inject(AdminAuth);

  ngOnInit(): void {
    // withComponentInputBinding sets absent query params to undefined, overriding the input defaults.
    const st = this.st() ?? '';
    this.query.set(this.q() ?? ''); this.category.set(this.cat() ?? ''); this.storage.set(this.stor() ?? '');
    if (['ativos', 'inativos', ''].includes(st)) this.status.set(st || 'ativos');
    void this.load();
  }
  async load(retry = false): Promise<void> {
    this.state.set('loading'); this.items.set([]);
    try {
      if (this.fixture()) {
        if (this.sim() === 'loadingPage' && !retry) return;
        if (this.sim() === 'listError' && !retry) throw new Error('fixture error');
        this.canManage.set(this.sim() !== 'noPerm');
        this.items.set(this.sim() === 'empty' ? [] : fixtureProducts.map(product => ({ ...product, stock: fixtureStock.find(item => item.id === product.id) })));
      } else {
        const token = await this.auth.accessToken(); if (!token) { this.state.set('denied'); return; }
        const [response, stockResponse] = await Promise.all([
          fetch(`${this.auth.apiBase}/admin/catalog/products`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', redirect: 'error' }),
          fetch(`${this.auth.apiBase}/admin/stock`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', redirect: 'error' }),
        ]);
        if (response.status === 401 || stockResponse.status === 401) { this.auth.expire(); this.state.set('denied'); return; }
        if (response.status === 403 || stockResponse.status === 403) { this.state.set('denied'); return; }
        if (!response.ok || !stockResponse.ok) throw new Error('products unavailable');
        const body = await response.json() as { items: ProductSummary[]; canManage?: boolean };
        const stockBody = await stockResponse.json() as { items: ProductStock[] };
        if (!Array.isArray(body.items) || !Array.isArray(stockBody.items)) throw new Error('invalid products');
        const stockById = new Map(stockBody.items.map(item => [item.id, item]));
        this.items.set(body.items.map(item => ({ ...item, stock: stockById.get(item.id) })));
        this.canManage.set(body.canManage !== false);
      }
      this.page.set(1); this.state.set('ready');
    } catch { this.state.set('error'); }
  }
  resetPage(): void { this.page.set(1); }
  clearFilters(): void { this.query.set(''); this.category.set(''); this.mode.set(''); this.storage.set(''); this.status.set('ativos'); this.low.set(false); this.page.set(1); }
}
