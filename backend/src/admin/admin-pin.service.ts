import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { randomBytes, randomUUID, pbkdf2 as pbkdf2Callback } from 'node:crypto';
import { promisify } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { AdminAuthorizationService } from '../auth/admin-authorization.service';

const pbkdf2 = promisify(pbkdf2Callback);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pinPattern = /^[0-9]{6}$/;
type PinSave = { ok: true; credentialVersion: number } | { ok: false; reason: 'invalid_pin' | 'denied' | 'unavailable' };
type PinStatus = { ok: true; configured: boolean; credentialVersion: number } | { ok: false; reason: 'denied' | 'unavailable' };

@Injectable()
export class AdminPinService {
  constructor(private readonly authorization: AdminAuthorizationService) {}

  private async clients(bearer: string | undefined) {
    await this.authorization.requireAdmin(bearer);
    const url = process.env.SUPABASE_URL, anonKey = process.env.SUPABASE_ANON_KEY;
    const serviceKey = process.env.JG_SUPABASE_SERVICE_KEY;
    if (!url || !anonKey || !serviceKey) throw new ServiceUnavailableException();
    const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
    const admin = createClient(url, anonKey, { auth, global: { headers: { Authorization: bearer! } } });
    // Privileged key is server-only. Never accept privileged parameters from a client.
    const privileged = createClient(url, serviceKey, { auth, global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (serviceKey.startsWith('sb_') && headers.get('Authorization') === `Bearer ${serviceKey}`) headers.delete('Authorization');
      headers.set('apikey', serviceKey);
      return fetch(input, { ...init, headers, redirect: 'manual' });
    } } });
    return { admin, privileged };
  }

  async status(bearer: string | undefined, employeeId: string): Promise<PinStatus> {
    if (!uuid.test(employeeId)) return { ok: false, reason: 'denied' };
    try {
      const { privileged } = await this.clients(bearer);
      const { data, error } = await privileged.rpc('jg_server_get_pin_credential', { p_employee_id: employeeId });
      if (error || !Array.isArray(data) || data.length > 1) return { ok: false, reason: 'unavailable' };
      if (!data.length) return { ok: true, configured: false, credentialVersion: 0 };
      const version = Number(data[0]?.credential_version);
      if (!Number.isSafeInteger(version) || version < 1) return { ok: false, reason: 'unavailable' };
      return { ok: true, configured: true, credentialVersion: version };
    } catch { return { ok: false, reason: 'unavailable' }; }
  }

  async save(bearer: string | undefined, employeeId: string, pin: unknown, confirmation: unknown): Promise<PinSave> {
    if (!uuid.test(employeeId)) return { ok: false, reason: 'denied' };
    if (typeof pin !== 'string' || !pinPattern.test(pin) || pin !== confirmation) return { ok: false, reason: 'invalid_pin' };
    try {
      let { admin, privileged } = await this.clients(bearer);
      const pepper = process.env.PIN_PEPPER_V1;
      if (!pepper) return { ok: false, reason: 'unavailable' };
      const salt = randomBytes(16);
      const hash = await pbkdf2(Buffer.from(pin + pepper, 'utf8'), salt, 600000, 32, 'sha256');
      const encoded = `pbkdf2-sha256$600000$${salt.toString('base64')}$${hash.toString('base64')}`;
      hash.fill(0); salt.fill(0);
      // Reauthorize after slow hashing; DB RPCs must recheck permissions under locks.
      ({ admin, privileged } = await this.clients(bearer));
      const ticket = await admin.rpc('jg_admin_begin_pin_change', { p_employee_id: employeeId, p_correlation_id: randomUUID() });
      if (ticket.error || typeof ticket.data !== 'string' || !uuid.test(ticket.data)) return { ok: false, reason: 'unavailable' };
      // Single DB transaction owns ticket consumption, credential update, version, revocation and audit.
      // Do not retry uncertain writes: they may already have committed.
      const saved = await privileged.rpc('jg_server_set_employee_pin', {
        p_ticket_id: ticket.data, p_encoded_hash: encoded, p_pepper_version: 1,
      });
      const version = Number(saved.data);
      if (saved.error || !Number.isSafeInteger(version) || version < 1) return { ok: false, reason: 'unavailable' };
      return { ok: true, credentialVersion: version };
    } catch { return { ok: false, reason: 'unavailable' }; }
  }
}
