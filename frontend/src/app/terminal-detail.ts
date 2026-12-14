import { Component, effect, inject, input, signal } from '@angular/core';
import { CanDeactivateFn, Router, RouterLink } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { fixtures } from './fixtures';
import { Badge, Button, Card, Selection, ModalDialog, Icon } from './ui';
import { TerminalSession } from './terminal-session';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import qrcode from 'qrcode-generator';

interface Terminal { id: string; name: string; status: 'awaiting_activation' | 'active' | 'revoked'; }

export const terminalDetailCanDeactivate: CanDeactivateFn<TerminalDetail> = (component, _current, _currentState, next) =>
  component.requestExit(next?.url ?? '/admin/terminais');

@Component({
  selector: 'jg-terminal-detail', imports: [RouterLink, Badge, Button, Card, Selection, ModalDialog, Icon],
  templateUrl: './terminal-detail.html', styleUrl: './terminal-detail.css',
})
export class TerminalDetail {
  readonly fixture = input(false);
  readonly id = input.required<string>();
  readonly terminal = signal<Terminal | undefined>(undefined);
  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  readonly code = signal<string | undefined>(undefined);
  readonly qr = signal<SafeHtml | ''>('');
  private readonly sanitizer = inject(DomSanitizer);
  readonly terminalAppUrl = `${location.origin}/terminal`;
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
  readonly appLinkCopied = signal(false);
  copyAppLink(): void { void navigator.clipboard?.writeText(this.terminalAppUrl).then(() => this.appLinkCopied.set(true)); }
  copyCode(): void { const value = this.code(); if (!value) return; void navigator.clipboard?.writeText(value); }
  private makeQr(value: string): SafeHtml {
    // Real QR Code (error correction M, no quiet zone), generated in the browser from the creation response.
    // The payload is exactly the activation code: no URL and no remote QR service.
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    // Angular's HTML sanitizer drops <svg>; this markup is built locally by the QR library from the code alone.
    return this.sanitizer.bypassSecurityTrustHtml(qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }));
  }

}
