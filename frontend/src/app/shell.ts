import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, ElementRef, effect, inject, input, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AdminAuth } from './admin-auth';
import { Button, Icon } from './ui';

@Component({
  selector: 'jg-shell',
  host: { '(window:offline)': 'offline.set(true)', '(window:online)': 'offline.set(false)' },
  imports: [NgTemplateOutlet, Button, RouterLink, RouterLinkActive, RouterOutlet, Icon],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  readonly auth = inject(AdminAuth);
  readonly fixture = input(false);
  readonly sim = input('');
  readonly collapsedParam = input('', { alias: 'collapsed' });
  readonly collapsed = signal(false);
  readonly offline = signal(!navigator.onLine);
  readonly menuOpen = signal(false);
  readonly router = inject(Router);
  /** True while a navigation takes longer than a blink (guard check, lazy chunk); drives the top progress bar. */
  readonly navigating = signal(false);
  private navTimer?: ReturnType<typeof setTimeout>;
  readonly identity = computed(() => this.fixture()
    ? { name: 'Ana Ribeiro', email: 'ana@example.test' }
    : this.auth.identity());
  readonly initials = computed(() => this.identity().name.split(/\s+/).slice(0, 2).map(name => name[0]).join('').toUpperCase());
  private readonly url = toSignal(this.router.events.pipe(
    filter(event => event instanceof NavigationEnd),
    map(event => event.urlAfterRedirects),
  ), { initialValue: this.router.url });
  private readonly segments = computed(() => this.router.parseUrl(this.url()).root.children['primary']?.segments ?? []);
  readonly current = computed(() =>
    this.links.find(link => link.path === '/admin/' + this.segments()[1]?.path) ?? this.links[0]);
  readonly detail = computed(() => {
    const record = this.segments()[2]?.path;
    if (!record) return '';
    return record === 'novo' ? 'Novo cadastro' : this.current().detail;
  });
  readonly unavailable = [
    { key: 'estoque', label: 'Estoque', icon: '▤' },
    { key: 'validades', label: 'Validades', icon: '◷' },
    { key: 'relatorios', label: 'Relatórios', icon: '▥' },
  ];
  readonly sessionExpired = computed(() => this.auth.expired() || (this.fixture() && this.sim() === 'session-expired'));

  readonly exiting = signal(false);
  readonly exitError = signal(false);
  private readonly expiredDialog = viewChild<ElementRef<HTMLDialogElement>>('expiredDialog');
  private readonly signOutButton = viewChild<Button, ElementRef<HTMLButtonElement>>('signOut', { read: ElementRef });

  constructor() {
    this.router.events.subscribe(event => {
      if (event instanceof NavigationStart) {
        clearTimeout(this.navTimer);
        this.navTimer = setTimeout(() => this.navigating.set(true), 120);
      } else if (event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationError) {
        clearTimeout(this.navTimer);
        this.navigating.set(false);
      }
      // A tab opened before a deploy asks for lazy chunks that no longer exist: load the page fresh instead of failing silently.
      if (event instanceof NavigationError && /dynamically imported module|Loading chunk|Importing a module script failed|Failed to fetch/i.test(String(event.error?.message ?? event.error))) {
        window.location.assign(event.url);
      }
    });
    effect(() => this.collapsed.set(this.fixture() && this.collapsedParam() === '1'));
    effect(() => this.expiredDialog()?.nativeElement.showModal());
    effect(onCleanup => {
      if (!this.auth.welcome()) return;
      const timeout = setTimeout(() => this.auth.welcome.set(''), 5000);
      onCleanup(() => clearTimeout(timeout));
    });
  }

  async exit(expired = false): Promise<void> {
    this.exiting.set(true);
    this.exitError.set(false);
    try {
      await this.auth.signOut(expired ? 'expired' : 'loggedOut');
    } catch {
      this.exitError.set(true);
    } finally {
      this.exiting.set(false);
    }
  }

  openDrawer(drawer: HTMLDialogElement): void {
    drawer.showModal();
    drawer.querySelector<HTMLElement>('nav a')?.focus();
  }

  focusMenuItem(): void {
    requestAnimationFrame(() => {
      if (this.menuOpen()) this.signOutButton()?.nativeElement.focus();
    });
  }

  retryConnection(): void {
    if (this.fixture() && this.sim() === 'offline') {
      void this.router.navigate([], { queryParams: { sim: null }, queryParamsHandling: 'merge' });
    } else if (navigator.onLine) {
      window.location.reload();
    }
  }

  readonly links = [
    { path: '/admin', label: 'Painel', testId: 'nav.painel', icon: 'layout', exact: true, detail: '' },
    { path: '/admin/funcionarios', label: 'Funcionários', testId: 'nav.funcionarios', icon: 'users', exact: false, detail: 'Funcionário' },
    { path: '/admin/terminais', label: 'Terminais', testId: 'nav.terminais', icon: 'monitor', exact: false, detail: 'Terminal' },
    { path: '/admin/produtos', label: 'Produtos', testId: 'nav.produtos', icon: 'package', exact: false, detail: 'Produto' },
    { path: '/admin/estoque', label: 'Estoque', testId: 'nav.estoque', icon: 'archive', exact: false, detail: 'Estoque' },
    { path: '/admin/movimentacoes', label: 'Movimentações', testId: 'nav.movimentacoes', icon: 'refresh', exact: false, detail: 'Movimentação' },
  ];
}
