import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { createHmac, pbkdf2 as pbkdf2Callback, randomUUID, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { TerminalAuthService } from './terminal-auth.service';
import { isEmployeePin } from '../security/employee-pin';

const pbkdf2 = promisify(pbkdf2Callback);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DUMMY_HASH = 'pbkdf2-sha256$600000$aaCnbHfqem/XSCM5XEMyQA==$IkCABhq++22dlT68WWmFo2GKazl27nNdh1VLfjvlO6I=';
const hashPattern = /^pbkdf2-sha256\$([0-9]{6,7})\$([A-Za-z0-9+/]{22}==)\$([A-Za-z0-9+/]{43}=)$/;
type Result = { ok: true; operationId: string } | { ok: true; operationId: string; movementId: string; packageCodes?: string[] } | { ok: false; reason: 'denied' | 'unavailable' };
function scope(key: string, type: string, value: string) {
  return createHmac('sha256', key).update(type + ':' + value).digest('hex');
}
async function verify(pin: string, pepper: string, encoded: string): Promise<boolean> {
  const m = hashPattern.exec(encoded);
  if (!m || !isEmployeePin(pin)) return false;
  const iterations = Number(m[1]);
  if (iterations < 600000 || iterations > 5000000) return false;
  const salt = Buffer.from(m[2], 'base64'), expected = Buffer.from(m[3], 'base64');
  if (salt.length !== 16 || expected.length !== 32 || salt.toString('base64') !== m[2] || expected.toString('base64') !== m[3]) return false;
  const derived = await pbkdf2(Buffer.from(pin + pepper, 'utf8'), salt, iterations, 32, 'sha256');
  const matched = timingSafeEqual(derived, expected);
  derived.fill(0); expected.fill(0); salt.fill(0);
  return matched;
}
@Injectable()
export class TerminalConfirmationService {
  constructor(private readonly terminalAuth: TerminalAuthService) {}
  async confirm(bearer: string | undefined, operationId: unknown, employeeId: unknown, pin: unknown): Promise<Result> {
    if (typeof operationId !== 'string' || !uuid.test(operationId) || typeof employeeId !== 'string' || !uuid.test(employeeId) ||
        typeof pin !== 'string' || pin.length > 128) return { ok: false, reason: 'denied' };
    try {
      const terminal = await this.terminalAuth.authenticate(bearer);
      const url = process.env.SUPABASE_URL, publicKey = process.env.SUPABASE_ANON_KEY;
      const serviceKey = process.env.JG_SUPABASE_SERVICE_KEY, pepper = process.env.PIN_PEPPER_V1;
      const attemptKey = process.env.ATTEMPT_HMAC_KEY;
      if (!url || !publicKey || !serviceKey || !pepper || !attemptKey) return { ok: false, reason: 'unavailable' };
      const auth = { persistSession: false, autoRefreshToken: false };
      const sentPosts = new Set<string>();
      const privileged: SupabaseClient = createClient(url, serviceKey, { auth, global: { fetch: (input, init) => {
        // Each RPC POST in this flow is issued once, even if the SDK retries a failed fetch.
        if (init?.method === 'POST') {
          const url = input instanceof Request ? input.url : String(input);
          if (sentPosts.has(url)) throw new Error('Confirmation RPC already sent');
          sentPosts.add(url);
        }
        const headers = new Headers(init?.headers);
        if (serviceKey.startsWith('sb_') && headers.get('Authorization') === `Bearer ${serviceKey}`) headers.delete('Authorization');
        headers.set('apikey', serviceKey);
        return fetch(input, { ...init, headers, redirect: 'manual' });
      } } });
      const { data: operation, error: opError } = await privileged.from('operation_requests')
        .select('id,operation_type,command,command_hash,version,terminal_id,session_id,state').eq('id', operationId).maybeSingle();
      if (opError) return { ok: false, reason: 'unavailable' };
      const referenceCommand = operation?.operation_type === 'jg_reference_check';
      const catalogLinkCommand = operation?.operation_type === 'jg_catalog_link_barcode';
      const stockCommand = ['jg_stock_receipt', 'jg_stock_withdrawal', 'jg_stock_transfer', 'jg_stock_correction'].includes(operation?.operation_type);
      if (!operation || operation.id !== operationId || (!referenceCommand && !catalogLinkCommand && !stockCommand) ||
          operation.state !== 'prepared' || operation.terminal_id !== terminal.terminalId ||
          operation.session_id !== terminal.sessionId || !Number.isSafeInteger(operation.version) || operation.version < 1 ||
          typeof operation.command_hash !== 'string' || !/^[0-9a-f]{64}$/.test(operation.command_hash) ||
          !operation.command || typeof operation.command !== 'object' || Array.isArray(operation.command) ||
          (referenceCommand && (Object.keys(operation.command).length !== 2 || operation.command.kind !== 'reference_check' || operation.command.v !== 1)) ||
          (catalogLinkCommand && (Object.keys(operation.command).length !== 5 || operation.command.kind !== 'catalog_link_barcode' || operation.command.v !== 1 ||
            typeof operation.command.code !== 'string' || operation.command.code.trim().length === 0 ||
            operation.command.code.trim().length > 200 ||
            !['ean8', 'ean13', 'upca', 'gtin14', 'other'].includes(operation.command.symbology) ||
            typeof operation.command.presentationId !== 'string' || !uuid.test(operation.command.presentationId))) ||
          (stockCommand && (operation.command.v !== 1 || typeof operation.command.kind !== 'string' || !Array.isArray(operation.command.items) || operation.command.items.length < 1))
        )
        return { ok: false, reason: 'denied' };
      // Until a trusted edge adapter supplies a verified client address, the origin bucket is per
      // terminal. A single shared bucket turned the limiter into a restaurant-wide lockout: 5 wrong
      // PINs (or 10 attempts) anywhere in 15 minutes blocked every terminal. Brute force stays
      // bounded by the employee bucket (across terminals) and the terminal bucket.
      const scopes = { p_employee_hash: scope(attemptKey, 'employee', employeeId.toLowerCase()),
        p_terminal_hash: scope(attemptKey, 'terminal', terminal.terminalId.toLowerCase()),
        p_origin_hash: scope(attemptKey, 'origin', 'origin:unverified:terminal:' + terminal.terminalId.toLowerCase()) };
      const admitted = await privileged.rpc('jg_admit_pin_attempt', scopes);
      if (admitted.error || !Array.isArray(admitted.data)) return { ok: false, reason: 'unavailable' };
      if (admitted.data[0]?.admitted !== true) return { ok: false, reason: 'denied' };
      const credential = await privileged.rpc('jg_server_get_pin_credential', { p_employee_id: employeeId });
      if (credential.error || !Array.isArray(credential.data) || credential.data.length > 1) return { ok: false, reason: 'unavailable' };
      const row = credential.data[0];
      const { data: roles, error: rolesError } = await privileged.from('employee_roles').select('role').eq('employee_id', employeeId);
      if (rolesError || !Array.isArray(roles)) return { ok: false, reason: 'unavailable' };
      const requiredRole = referenceCommand ? 'operator' : stockCommand ?
        (operation.operation_type === 'jg_stock_correction' ?
          (roles.some((r: { role: string }) => r.role === 'stock_manager') ? 'stock_manager' :
            (roles.some((r: { role: string }) => r.role === 'administrator') ? 'administrator' : null)) :
          (roles.some((r: { role: string }) => r.role === 'operator') ? 'operator' :
            (roles.some((r: { role: string }) => r.role === 'stock_manager') ? 'stock_manager' :
              (roles.some((r: { role: string }) => r.role === 'administrator') ? 'administrator' : null)))) :
        (roles.some((r: { role: string }) => r.role === 'stock_manager') ? 'stock_manager' :
          (roles.some((r: { role: string }) => r.role === 'administrator') ? 'administrator' : null));
      const credentialVersion = Number(row?.credential_version);
      const hasCredential = row?.pepper_version === 1 && typeof row.encoded_hash === 'string' &&
        Number.isSafeInteger(credentialVersion) && credentialVersion > 0;
      const matched = await verify(pin, pepper, hasCredential ? row.encoded_hash : DUMMY_HASH);
      if (!hasCredential || !matched || !requiredRole) {
        const failed = await privileged.rpc('jg_record_pin_failure', scopes);
        if (failed.error) return { ok: false, reason: 'unavailable' };
        return { ok: false, reason: 'denied' };
      }
      // One SECURITY DEFINER domain RPC performs authorization issuance, single-use consumption,
      // effect and audit in one database transaction. No separate consume call and no automatic retries.
      const committed = await privileged.rpc(referenceCommand ? 'jg_execute_reference_check' : catalogLinkCommand ? 'jg_execute_catalog_link_barcode' : 'jg_execute_stock_operation', {
        p_operation_id: operationId, p_operation_version: operation.version, p_command_hash: operation.command_hash,
        p_terminal_id: terminal.terminalId, p_session_id: terminal.sessionId, p_employee_id: employeeId,
        p_credential_version: credentialVersion, p_required_role: requiredRole, p_correlation_id: randomUUID(),
      });
      if (committed.error?.code === 'PT403') return { ok: false, reason: 'denied' };
      if (committed.error || committed.data !== operationId) return { ok: false, reason: 'unavailable' };
      if (stockCommand) {
        const { data: completed, error: resultError } = await privileged.from('operation_requests')
          .select('result').eq('id', operationId).maybeSingle();
        const packageCodes = completed?.result?.packageCodes;
        const movementId = completed?.result?.movementId;
        if (resultError || !completed || typeof movementId !== 'string' || !uuid.test(movementId) || (packageCodes !== undefined &&
          (!Array.isArray(packageCodes) || packageCodes.some(code => typeof code !== 'string' || !/^JG-[0-9]{6}$/.test(code))))) {
          return { ok: false, reason: 'unavailable' };
        }
        return packageCodes === undefined ? { ok: true, operationId, movementId } : { ok: true, operationId, movementId, packageCodes };
      }
      return { ok: true, operationId };
    } catch (error) {
      return { ok: false, reason: error instanceof UnauthorizedException ? 'denied' : 'unavailable' };
    }
  }
}
