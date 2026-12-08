import { Component, ElementRef, effect, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { Button } from './ui';

@Component({
  selector: 'jg-shell',
  imports: [Button, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    @if (auth.expired()) {
      <dialog #expiredDialog class="expired-dialog" aria-labelledby="expired-title" (cancel)="$event.preventDefault()">
        <h2 id="expired-title">Sua sessão expirou</h2>
        <p>Entre novamente para continuar de onde parou.</p>
        @if (exitError()) { <p class="errmsg" role="alert">Não foi possível encerrar a sessão. Tente novamente.</p> }
        <button jg-button type="button" variant="pri" [disabled]="exiting()" (click)="exit(true)">Entrar novamente</button>
      </dialog>
    </div>
    <div [hidden]="auth.expired()">
    <header>
      <button jg-button type="button" variant="ghost" class="drawer-trigger" aria-label="Abrir menu"
        aria-haspopup="dialog" (click)="drawer.showModal()">☰</button>
      <strong>Jeito Gostoso</strong>
    </header>
    <div class="layout" [class.collapsed]="collapsed()">
      <aside>
        <button jg-button type="button" variant="ghost" class="collapse" (click)="collapsed.set(!collapsed())"
          [attr.aria-label]="collapsed() ? 'Expandir menu' : 'Recolher menu'">
          <span aria-hidden="true">{{ collapsed() ? '»' : '«' }}</span>
        </button>
        <nav aria-label="Administração">
          @for (link of links; track link.path) {
            <a [routerLink]="link.path" routerLinkActive="active" ariaCurrentWhenActive="page"
              [routerLinkActiveOptions]="{exact: link.exact}" [attr.aria-label]="link.label" [attr.data-testid]="link.testId" [title]="link.label">
              <span aria-hidden="true">{{ link.icon }}</span><span class="link-label">{{ link.label }}</span>
            </a>
          }
          @if (!fixture()) {
            <button jg-button type="button" variant="ghost" [disabled]="exiting()" (click)="exit()">Sair</button>
          }
        </nav>
      </aside>
      <main><div class="content"><router-outlet /></div></main>
    </div>
    @if (exitError()) { <p class="errmsg" role="alert">Não foi possível encerrar a sessão. Tente novamente.</p> }
    @if (auth.welcome(); as welcome) {
      <div class="welcome alert al-ok" role="status">
        <div><b>{{ welcome }}</b>Você entrou no painel.</div>
        <button jg-button type="button" variant="ghost" aria-label="Fechar aviso" (click)="auth.welcome.set('')">×</button>
      </div>
    }
    <dialog #drawer aria-label="Menu de administração" (click)="$event.target === drawer && drawer.close()">
      <nav aria-label="Administração">
        @for (link of links; track link.path) {
          <a [routerLink]="link.path" routerLinkActive="active" ariaCurrentWhenActive="page"
            [routerLinkActiveOptions]="{exact: link.exact}" (click)="drawer.close()">{{ link.label }}</a>
        }
        @if (!fixture()) {
          <button jg-button type="button" variant="ghost" [disabled]="exiting()" (click)="drawer.close(); exit()">Sair</button>
        }
        <button jg-button type="button" variant="sec" (click)="drawer.close()">Fechar menu</button>
      </nav>
    </dialog>
    </div>
  `,
  styles: `
    header { display: flex; align-items: center; gap: var(--space-2); min-height: var(--header-h);
      padding-inline: var(--space-6); background: var(--surface); border-bottom: 1px solid var(--border); }
    .layout { display: grid; grid-template-columns: var(--sidebar-w) minmax(0, 1fr);
      min-height: calc(100dvh - var(--header-h)); }
    aside { background: var(--surface); border-inline-end: 1px solid var(--border); padding: var(--space-3); }
    .collapsed { grid-template-columns: var(--sidebar-rail-w) minmax(0, 1fr); }
    .collapsed .link-label { display: none; }
    nav { display: grid; gap: var(--space-1); }
    nav a { display: flex; gap: var(--space-2); padding: var(--space-2); border-radius: var(--r); text-decoration: none; }
    nav a:hover, nav a.active { background: var(--primary-soft); }
    main { padding: var(--space-6); }
    .content { container-type: inline-size; max-width: var(--content-max); margin-inline: auto; }
    .drawer-trigger { display: none; }
    dialog { margin: 0; border: 0; height: 100%; max-height: none; width: min(288px, 86vw);
      padding: var(--space-4); background: var(--surface); color: var(--text); }
    .expired-dialog { margin: auto; height: auto; width: min(440px, calc(100% - 32px)); border-radius: var(--r-lg); }
    .expired-dialog p { margin-block: 12px; }
    .welcome { position: fixed; inset: auto 16px 16px auto; z-index: 1; }
    dialog::backdrop { background: rgb(0 0 0 / 48%); }
    @media (width < 1024px) {
      .drawer-trigger { display: inline-flex; }
      .collapse, .link-label { display: none; }
      .layout { grid-template-columns: var(--sidebar-rail-w) minmax(0, 1fr); }
    }
    @media (width < 640px) {
      .layout, .layout.collapsed { grid-template-columns: minmax(0, 1fr); }
      aside { display: none; }
      main { padding: var(--space-4); }
    }
  `,
})
export class Shell {
  readonly auth = inject(AdminAuth);
  readonly fixture = input(false);
  readonly exiting = signal(false);
  readonly exitError = signal(false);
  private readonly expiredDialog = viewChild<ElementRef<HTMLDialogElement>>('expiredDialog');

  constructor() {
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

  readonly collapsed = signal(false);
  readonly links = [
    { path: '/admin', label: 'Painel', testId: 'nav.painel', icon: '⌂', exact: true },
    { path: '/admin/funcionarios', label: 'Funcionários', testId: 'nav.funcionarios', icon: '♙', exact: false },
    { path: '/admin/terminais', label: 'Terminais', testId: 'nav.terminais', icon: '▣', exact: false },
  ];
}
