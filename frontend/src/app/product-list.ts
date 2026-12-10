import { Component, OnChanges, OnInit, SimpleChanges, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { categories, filterProducts, fixtureProducts, productPageSize, type ProductSummary } from './product-list-model';
import { Badge, Button } from './ui';

@Component({
  selector: 'jg-product-list', imports: [RouterLink, Badge, Button], templateUrl: './product-list.html', styleUrl: './product-list.css',
})
export class ProductList implements OnInit, OnChanges {
  // The route supplies this value in both builds.  It must be required so the
  // first load cannot run before route input binding and accidentally choose
  // the live/API branch in the fixture build.
  readonly fixture = input.required<boolean>(); readonly sim = input('');
  readonly q = input(''); readonly cat = input(''); readonly stor = input(''); readonly st = input('');
  readonly query = signal(''); readonly category = signal(''); readonly mode = signal(''); readonly storage = signal(''); readonly status = signal('ativos');
  readonly items = signal<readonly ProductSummary[]>([]); readonly state = signal<'loading' | 'ready' | 'error' | 'denied'>('loading');
  readonly canManage = signal(true); readonly page = signal(1); readonly categories = categories;
  readonly results = computed(() => filterProducts(this.items(), { q: this.query(), category: this.category(), mode: this.mode(), storage: this.storage(), status: this.status() }));
  readonly pages = computed(() => Math.max(1, Math.ceil(this.results().length / productPageSize)));
  readonly pageNumbers = computed(() => Array.from({ length: this.pages() }, (_, index) => index + 1));
  readonly pageEnd = computed(() => Math.min(this.page() * productPageSize, this.results().length));
  readonly visible = computed(() => this.results().slice((this.page() - 1) * productPageSize, this.page() * productPageSize));
  readonly hasFilters = computed(() => Boolean(this.query().trim() || this.category() || this.mode() || this.storage() || this.status() !== 'ativos'));
  private readonly auth = inject(AdminAuth);
  private initialized = false;

  ngOnInit(): void {
    this.query.set(this.q()); this.category.set(this.cat()); this.storage.set(this.stor());
    if (['ativos', 'inativos', ''].includes(this.st())) this.status.set(this.st() || 'ativos');
    this.initialized = true;
    void this.load();
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Lazy route input binding can finish after ngOnInit. Reload when that
    // happens so the fixture route cannot accidentally use the live branch.
    if (this.initialized && Object.keys(changes).some(key => ['fixture', 'sim', 'q', 'cat', 'stor', 'st'].includes(key))) {
      this.query.set(this.q()); this.category.set(this.cat()); this.storage.set(this.stor());
      this.status.set(['ativos', 'inativos', ''].includes(this.st()) ? this.st() || 'ativos' : 'ativos');
      void this.load();
    }
  }
  async load(retry = false): Promise<void> {
    this.state.set('loading'); this.items.set([]);
    try {
      if (this.fixture()) {
        if (this.sim() === 'loadingPage' && !retry) return;
        if (this.sim() === 'listError' && !retry) throw new Error('fixture error');
        this.canManage.set(this.sim() !== 'noPerm');
        this.items.set(this.sim() === 'empty' ? [] : fixtureProducts);
      } else {
        const token = await this.auth.accessToken(); if (!token) { this.state.set('denied'); return; }
        const response = await fetch(`${this.auth.apiBase}/admin/products`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', redirect: 'error' });
        if (response.status === 401) { this.auth.expire(); this.state.set('denied'); return; }
        if (response.status === 403) { this.state.set('denied'); return; }
        if (!response.ok) throw new Error('products unavailable');
        const body = await response.json() as { items: ProductSummary[]; canManage?: boolean };
        if (!Array.isArray(body.items)) throw new Error('invalid products');
        this.items.set(body.items); this.canManage.set(body.canManage !== false);
      }
      this.page.set(1); this.state.set('ready');
    } catch { this.state.set('error'); }
  }
  resetPage(): void { this.page.set(1); }
  clearFilters(): void { this.query.set(''); this.category.set(''); this.mode.set(''); this.storage.set(''); this.status.set('ativos'); this.page.set(1); }
}
