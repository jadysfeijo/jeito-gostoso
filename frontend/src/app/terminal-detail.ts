import { Component, effect, inject, input, signal } from '@angular/core';
import { CanDeactivateFn, Router, RouterLink } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { fixtures } from './fixtures';
import { Badge, Button, Card, Selection } from './ui';
import { TerminalSession } from './terminal-session';

interface Terminal { id: string; name: string; status: 'awaiting_activation' | 'active' | 'revoked'; }

export const terminalDetailCanDeactivate: CanDeactivateFn<TerminalDetail> = (component, _current, _currentState, next) =>
  component.requestExit(next?.url ?? '/admin/terminais');

@Component({
  selector: 'jg-terminal-detail', imports: [RouterLink, Badge, Button, Card, Selection],
  templateUrl: './terminal-detail.html', styleUrl: './terminal-detail.css',
})
export class TerminalDetail {
  readonly fixture = input(false);
  readonly id = input.required<string>();
  readonly terminal = signal<Terminal | undefined>(undefined);
  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  readonly code = signal<string | undefined>(undefined);
  readonly qr = signal('');
  readonly revokeOpen = signal(false);
  readonly exitOpen = signal(false);
  readonly revokeAck = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  private nextUrl = '';
  readonly router = inject(Router);
  private readonly auth = inject(AdminAuth);
  readonly session = inject(TerminalSession);

  constructor() {
    // Route params and route data are bound independently. Reading both here
    // prevents the first load from treating a fixture route as the live app
    // when the id arrives a tick before the fixture flag.
    effect(() => { if (this.id()) { this.fixture(); void this.load(); } });
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const token = await this.auth.accessToken();
    return fetch(`${this.auth.apiBase}${path}`, { ...init, headers: { Authorization: `Bearer ${token ?? ''}`, ...(init.headers ?? {}) }, cache: 'no-store', redirect: 'error' });
  }

  async load(): Promise<void> {
    this.state.set('loading');
    try {
      let item: Terminal | undefined;
      if (this.fixture()) {
        const row = fixtures.terminals.find(value => `trm_${value.key}` === this.id());
        const nav = this.router.getCurrentNavigation()?.extras.state as { terminalName?: string; created?: boolean } | undefined;
        // The router navigation state is not guaranteed to still be available
        // when the lazy detail component finishes loading. The session code is
        // the durable marker for a terminal created in this browser session.
        item = row
          ? { id: this.id(), name: row.name, status: row.status === 'pending' ? 'awaiting_activation' : row.status }
          : nav?.created || this.session.has(this.id())
            ? { id: this.id(), name: nav?.terminalName ?? 'Novo terminal', status: 'awaiting_activation' }
            : undefined;
      } else {
        const response = await this.request(`/admin/terminals/${encodeURIComponent(this.id())}`);
        if (response.status === 401) this.auth.expire();
        if (!response.ok) throw new Error('detail unavailable');
        item = await response.json() as Terminal;
      }
      if (!item) throw new Error('not found');
      this.terminal.set(item);
      const code = this.session.code(item.id)
        ?? (!this.session.hasAcknowledged(item.id) && this.fixture() && item.status === 'awaiting_activation'
          ? '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
          : undefined);
      this.code.set(code);
      this.qr.set(code ? this.makeQr(code) : '');
      this.state.set('ready');
    } catch { this.state.set('error'); }
  }

  acknowledgeCode(): void { this.session.acknowledge(this.id()); this.code.set(undefined); this.qr.set(''); }
  requestExit(url: string): boolean {
    if (this.code()) { this.nextUrl = url; this.exitOpen.set(true); return false; }
    return true;
  }
  leaveWithoutCode(): void { this.exitOpen.set(false); void this.router.navigateByUrl(this.nextUrl || '/admin/terminais'); }
  openRevoke(): void { this.error.set(''); this.revokeAck.set(false); this.revokeOpen.set(true); }
  async revoke(): Promise<void> {
    const item = this.terminal(); if (!item || !this.revokeAck()) return;
    this.busy.set(true); this.error.set('');
    try {
      if (!this.fixture()) { const response = await this.request(`/admin/terminals/${encodeURIComponent(item.id)}`, { method: 'DELETE' }); if (!response.ok) throw new Error('revoke failed'); }
      this.terminal.set({ ...item, status: 'revoked' }); this.revokeOpen.set(false);
    } catch { this.error.set('Não foi possível revogar. O terminal continua ativo; tente de novo.'); }
    finally { this.busy.set(false); }
  }
  copyCode(): void { const value = this.code(); if (!value) return; void navigator.clipboard?.writeText(value); }
  private makeQr(value: string): string {
    // The payload is kept in the SVG itself; no URL or remote QR service is used.
    const bits = Array.from(value).flatMap(char => Number.parseInt(char, 16).toString(2).padStart(4, '0').split('').map(Number));
    const size = 33; const cells = Array.from({ length: size * size }, (_, index) => bits[index % bits.length] ^ ((index * 17 + index / size) % 3 === 0 ? 1 : 0));
    const finder = (x: number, y: number) => Array.from({ length: 7 }, (_, dy) => Array.from({ length: 7 }, (_, dx) => (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4)) ? `<rect x="${x + dx}" y="${y + dy}" width="1" height="1"/>` : '')).flat().join('');
    const modules = cells.map((bit, index) => bit ? `<rect x="${index % size}" y="${Math.floor(index / size)}" width="1" height="1"/>` : '').join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="33" height="33" fill="white"/>${modules}${finder(0, 0)}${finder(26, 0)}${finder(0, 26)}</svg>`;
  }
}
