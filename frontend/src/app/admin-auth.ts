import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';

import { adminDestination, authFailure, type AuthNotice } from './auth-model';

type Access = 'allowed' | 'denied' | 'expired' | 'unavailable' | 'network';

@Injectable({ providedIn: 'root' })
export class AdminAuth {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly settings = (name: string) =>
    this.document.querySelector<HTMLMetaElement>(`meta[name="jg-${name}"]`)?.content.trim() ?? '';
  private readonly url = this.settings('supabase-url');
  private readonly key = this.settings('supabase-public-key');
  readonly apiBase = this.settings('api-base').replace(/\/$/, '');
  private client?: SupabaseClient;
  private recovery?: SupabaseClient;
  private passwordUpdated = false;
  private authorized?: Session;
  /** When the current session was last confirmed by /admin/me; page APIs still authorize every request. */
  private authorizedAt = 0;
  private handoff?: { token: string; destination: string };
  private loginState?: { notice?: AuthNotice; denied?: boolean; email: string };
  readonly expired = signal(false);
  readonly welcome = signal('');

  identity(): { name: string; email: string } {
    const user = this.authorized?.user;
    const email = user?.email ?? '';
    const fullName = user?.user_metadata['full_name'];
    return { name: typeof fullName === 'string' && fullName.trim() ? fullName.trim() : email, email };
  }

  denyAccess(): Promise<boolean> {
    this.loginState = { email: this.identity().email, denied: true };
    this.authorized = undefined;
    this.handoff = undefined;
    return this.router.navigate(['/login'], { queryParams: { next: this.router.url } });
  }

  get supabase(): SupabaseClient | undefined {
    if (!this.client && this.url && this.key) {
      this.client = createClient(this.url, this.key, { auth: { detectSessionInUrl: false } });
      this.client.auth.onAuthStateChange(event => {
        if (event === 'SIGNED_OUT') this.expire();
      });
    }
    return this.client;
  }

  async authorize(session: Session): Promise<Access> {
    try {
      const response = await fetch(`${this.apiBase}/admin/me`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: 'no-store',
        redirect: 'error',
      });
      switch (response.status) {
        case 200: return 'allowed';
        case 401: return 'expired';
        case 403: return 'denied';
        default: return 'unavailable';
      }
    } catch {
      return 'network';
    }
  }

  async enter(session: Session, destination: string): Promise<void> {
    this.authorized = session;
    this.handoff = { token: session.access_token, destination };
    const name = session.user.user_metadata['full_name'];
    this.welcome.set(typeof name === 'string' && name.trim() ? `Olá, ${name.trim().split(/\s+/)[0]}` : 'Acesso liberado');
    if (!await this.router.navigateByUrl(destination)) this.welcome.set('');
  }

  async protect(destination: string) {
    if (this.expired()) return false;
    destination = adminDestination(destination);
    const { data, error } = await this.supabase?.auth.getSession() ?? {};
    if (this.expired()) return false;
    const session = data?.session;
    if (session) {
      const handoff = this.handoff;
      this.handoff = undefined;
      if (handoff?.token === session.access_token && handoff.destination === destination) return true;
      // Same session confirmed moments ago: navigate without another /admin/me round trip.
      // Each page's API calls are still authorized server-side, so a revoked role surfaces there.
      if (this.authorized?.access_token === session.access_token && Date.now() - this.authorizedAt < REAUTHORIZE_MS) return true;
      const result = await this.authorize(session);
      if (result === 'allowed') {
        this.authorized = session;
        this.authorizedAt = Date.now();
        return true;
      }
      if (result === 'expired' && this.authorized) {
        this.expire();
        return false;
      }
      this.loginState = {
        email: session.user.email ?? '',
        denied: result === 'denied',
        notice: result === 'denied' ? undefined : result,
      };
    } else if (this.authorized) {
      this.expire();
      return false;
    } else if (error && error.name !== 'AuthSessionMissingError') {
      this.loginState = { email: '', notice: authFailure(error) };
    }
    this.authorized = undefined;
    return this.router.createUrlTree(['/login'], { queryParams: { next: destination } });
  }

  takeLoginState() {
    const state = this.loginState;
    this.loginState = undefined;
    return state;
  }

  async accessToken(): Promise<string | undefined> {
    if (!this.authorized || this.expired()) return;
    const { data } = await this.supabase!.auth.getSession();
    if (!data.session || (data.session.expires_at ?? 0) * 1000 <= Date.now()) {
      this.expire();
      return;
    }
    return data.session.access_token;
  }

  expire(): void {
    if (this.authorized) this.expired.set(true);
  }

  async goToLoginAfterReset(): Promise<void> {
    this.loginState = { notice: 'resetDone', email: '' };
    await this.router.navigate(['/login']);
  }

  async signOut(notice?: 'expired' | 'loggedOut'): Promise<void> {
    const email = notice === 'expired' ? this.authorized?.user.email ?? '' : '';
    const destination = notice === 'expired' ? this.router.url : null;
    const client = this.supabase;
    if (client) {
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw error;
    }
    this.authorized = undefined;
    this.handoff = undefined;
    this.welcome.set('');
    this.expired.set(false);
    this.loginState = notice ? { notice, email } : undefined;
    await this.router.navigate(['/login'], { queryParams: { next: destination } });
  }

  async sendRecovery(email: string): Promise<AuthNotice | undefined> {
    if (!this.supabase) return 'unavailable';
    if (this.document.defaultView?.navigator.onLine === false) return 'network';
    const redirectTo = new URL('/login/nova-senha', this.document.baseURI).href;
    let transportFailure: 'network' | 'unavailable' | undefined;
    // A slow account lookup must not delay the confirmation or change its content.
    void this.supabase.auth.resetPasswordForEmail(email, { redirectTo }).then(({ error }) => {
      if (error && authFailure(error) === 'network') transportFailure = 'network';
      if (error?.status && error.status >= 500) transportFailure = 'unavailable';
    }).catch(() => {
      transportFailure = 'unavailable';
    });
    await new Promise(resolve => setTimeout(resolve, 900));
    return transportFailure;
  }

  async openRecovery(): Promise<boolean> {
    this.recovery = undefined;
    this.passwordUpdated = false;
    const browser = this.document.defaultView;
    if (!browser) return false;
    const url = new URL(browser.location.href);
    const hash = new URLSearchParams(url.hash.slice(1));
    if (url.hash || url.search) browser.history.replaceState(browser.history.state, '', url.pathname);
    if (!this.url || !this.key || hash.has('error') || url.searchParams.has('error')) return false;

    const access_token = hash.get('access_token');
    const refresh_token = hash.get('refresh_token');
    const tokenHash = url.searchParams.get('token_hash');
    const client = createClient(this.url, this.key, {
      auth: { detectSessionInUrl: false, persistSession: false, autoRefreshToken: false, storageKey: 'jg-recovery' },
    });
    if (hash.get('type') === 'recovery' && access_token && refresh_token) {
      const { data } = await client.auth.setSession({ access_token, refresh_token });
      if (!data.session) return false;
    } else if (url.searchParams.get('type') === 'recovery' && tokenHash) {
      const { data } = await client.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash });
      if (!data.session) return false;
    } else {
      return false;
    }
    this.recovery = client;
    return true;
  }

  async reset(password: string): Promise<AuthNotice | 'invalidLink' | undefined> {
    if (!this.recovery) return 'invalidLink';
    if (this.document.defaultView?.navigator.onLine === false) return 'network';
    if (!this.passwordUpdated) {
      const { error } = await this.recovery.auth.updateUser({ password });
      if (error) {
        if (error.status === 401 || error.status === 403 || error.name === 'AuthSessionMissingError') return 'invalidLink';
        return authFailure(error);
      }
      this.passwordUpdated = true;
    }
    const regular = await this.supabase?.auth.signOut({ scope: 'local' });
    if (regular?.error) return authFailure(regular.error);
    const recovery = await this.recovery.auth.signOut({ scope: 'local' });
    if (recovery.error) return authFailure(recovery.error);
    this.recovery = undefined;
    this.authorized = undefined;
    this.handoff = undefined;
    this.welcome.set('');
    this.expired.set(false);
    return undefined;
  }
}

const REAUTHORIZE_MS = 5 * 60_000;

export const requireAdmin: CanActivateFn = (_route, state) => inject(AdminAuth).protect(state.url);
