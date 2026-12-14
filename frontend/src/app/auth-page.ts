import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AdminAuth } from './admin-auth';
import { adminDestination, authFailure, type AuthNotice, validateLogin, validateReset } from './auth-model';
import { Icon } from './ui';

const alerts: Record<AuthNotice, [string, string]> = {
  invalid: ['E-mail ou senha incorretos.', 'Confira os dados e tente de novo.'],
  unavailable: ['Não foi possível verificar seu acesso agora.', 'Tente de novo em instantes. Se continuar, avise o responsável pelo sistema.'],
  network: ['Não foi possível conectar.', 'Verifique sua internet e tente de novo.'],
  expired: ['Sua sessão expirou.', 'Entre novamente para continuar de onde parou.'],
  loggedOut: ['Você saiu da sua conta.', ''],
  resetDone: ['Senha alterada.', 'Entre com a nova senha.'],
  limited: ['Muitas tentativas. Aguarde alguns minutos e tente de novo.', ''],
};

type View = 'login' | 'forgot' | 'reset' | 'denied' | 'sent' | 'checking' | 'invalidLink' | 'done';

@Component({
  selector: 'jg-auth-page',
  imports: [NgTemplateOutlet, Icon],
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.css',
})
export class AuthPage implements OnInit {
  readonly view = input.required<'login' | 'forgot' | 'reset'>();
  readonly screen = signal<View>('login');
  readonly notice = signal<AuthNotice | undefined>(undefined);
  readonly busy = signal(false);
  readonly success = signal(false);
  readonly resent = signal(false);
  readonly alerts = alerts;
  readonly fields = {
    email: { value: '', error: '' },
    password: { value: '', error: '', visible: false },
    confirm: { value: '', error: '', visible: false },
  };
  private readonly auth = inject(AdminAuth);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private next = '/admin';

  async ngOnInit(): Promise<void> {
    this.next = adminDestination(this.route.snapshot.queryParamMap.get('next') ?? this.document.defaultView?.history.state?.next);
    this.fields.email.value = this.document.defaultView?.history.state?.email ?? '';
    if (this.view() === 'login') {
      const state = this.auth.takeLoginState();
      if (state) {
        this.fields.email.value = state.email;
        this.notice.set(state.notice);
        if (state.denied) {
          this.screen.set('denied');
          return;
        }
      }
    }
    if (this.view() === 'reset') {
      this.screen.set('checking');
      try {
        this.screen.set(await this.auth.openRecovery() ? 'reset' : 'invalidLink');
      } catch {
        this.screen.set('invalidLink');
      }
      return;
    }
    this.screen.set(this.view());
  }

  edit(field: { value: string; error: string }, event: Event): void {
    field.value = (event.target as HTMLInputElement).value;
    field.error = '';
  }

  async go(view: 'login' | 'forgot', keepEmail = true): Promise<void> {
    await this.router.navigate([view === 'login' ? '/login' : '/login/recuperar'], {
      queryParams: view === 'login' && this.next !== '/admin' ? { next: this.next } : {},
      state: { email: keepEmail ? this.fields.email.value : '', next: this.next },
    });
  }

  private focus(id: string): void {
    requestAnimationFrame(() => this.document.getElementById(id)?.focus());
  }

  private validate(view: View): boolean {
    const { email, password, confirm } = this.fields;
    if (view === 'reset') {
      const errors = validateReset(password.value, confirm.value);
      password.error = errors.password;
      confirm.error = errors.confirm;
      if (password.error || confirm.error) this.focus(password.error ? 'new-password' : 'confirm-password');
      return !password.error && !confirm.error;
    }
    email.value = email.value.trim();
    const errors = validateLogin(email.value, view === 'login' ? password.value : undefined);
    email.error = errors.email;
    password.error = errors.password;
    if (email.error || password.error) this.focus(email.error ? 'email' : 'password');
    return !email.error && !password.error;
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy() || this.success()) return;
    this.notice.set(undefined);
    const view = this.screen();
    this.syncFromForm(event.target);
    if (!this.validate(view)) return;
    this.busy.set(true);
    try {
      if (view === 'login') await this.login();
      if (view === 'forgot') await this.sendRecovery();
      if (view === 'reset') {
        const result = await this.auth.reset(this.fields.password.value);
        if (result === 'invalidLink') this.screen.set('invalidLink');
        else if (result) this.notice.set(result);
        else {
          this.fields.password.value = this.fields.confirm.value = '';
          this.screen.set('done');
        }
      }
    } catch {
      this.notice.set('unavailable');
    } finally {
      this.busy.set(false);
    }
  }

  // Mobile password managers and browser autofill can fill the inputs without firing `input`
  // events, so the submitted form is the source of truth for what the user sees on screen.
  private syncFromForm(target: EventTarget | null): void {
    if (!(target instanceof HTMLFormElement)) return;
    const read = (id: string) => target.querySelector<HTMLInputElement>(`#${id}`)?.value;
    const email = read('email');
    if (email !== undefined) this.fields.email.value = email;
    const password = read('password') ?? read('new-password');
    if (password !== undefined) this.fields.password.value = password;
    const confirm = read('confirm-password');
    if (confirm !== undefined) this.fields.confirm.value = confirm;
  }

  private async login(): Promise<void> {
    const { email, password } = this.fields;
    if (this.document.defaultView?.navigator.onLine === false) {
      this.notice.set('network');
      return;
    }
    const client = this.auth.supabase;
    if (!client) {
      this.notice.set('unavailable');
      return;
    }
    const { data, error } = await client.auth.signInWithPassword({ email: email.value, password: password.value });
    if (error) {
      const notice = authFailure(error);
      this.notice.set(notice);
      if (notice === 'invalid') {
        password.value = '';
        this.focus('password');
      }
      return;
    }
    if (!data.session) {
      this.notice.set('unavailable');
      return;
    }
    const access = await this.auth.authorize(data.session);
    if (access === 'allowed') {
      password.value = '';
      this.success.set(true);
      await new Promise(resolve => setTimeout(resolve, 450));
      await this.auth.enter(data.session, this.next);
    } else if (access === 'denied') {
      password.value = '';
      this.screen.set('denied');
    } else {
      if (access !== 'network') password.value = '';
      this.notice.set(access === 'expired' ? 'unavailable' : access);
    }
  }

  private async sendRecovery(resend = false): Promise<void> {
    const failure = await this.auth.sendRecovery(this.fields.email.value);
    if (failure) this.notice.set(failure);
    else this.screen.set('sent');
    this.resent.set(resend && !failure);
  }

  async resend(): Promise<void> {
    if (this.busy()) return;
    this.notice.set(undefined);
    this.resent.set(false);
    this.busy.set(true);
    try {
      await this.sendRecovery(true);
    } catch {
      this.notice.set('unavailable');
    } finally {
      this.busy.set(false);
    }
  }

  async goToLoginAfterReset(): Promise<void> {
    await this.auth.goToLoginAfterReset();
  }

  async signOut(): Promise<void> {
    this.busy.set(true);
    try {
      await this.auth.signOut();
      this.fields.email.value = '';
      this.notice.set(undefined);
      this.screen.set('login');
    } catch {
      this.notice.set('unavailable');
    } finally {
      this.busy.set(false);
    }
  }
}
