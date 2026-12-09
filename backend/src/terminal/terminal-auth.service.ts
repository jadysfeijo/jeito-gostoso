import { randomUUID } from 'node:crypto';
import {
  BadRequestException, ConflictException, Injectable, ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const TERMINAL_OPERATION = {
  type: 'jg_reference_check',
  name: 'Verificação de referência',
  description: 'Verificação técnica da autorização do terminal, sem alteração de estoque.',
} as const;

@Injectable()
export class TerminalAuthService {
  private async verifyDevice(bearer: string | undefined) {
    if (!bearer || !/^Bearer [^\s]+$/.test(bearer)) throw new UnauthorizedException();
    const token = bearer.slice(7);
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_ANON_KEY;
    if (!url || !key) throw new ServiceUnavailableException('Terminal authorization unavailable');
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: bearer } },
    });
    const { data: identity, error } = await client.auth.getUser(token);
    if (error && (!error.status || error.status === 429 || error.status >= 500)) {
      throw new ServiceUnavailableException('Terminal authorization unavailable');
    }
    if (error || identity.user?.is_anonymous !== true) throw new UnauthorizedException();

    // Only read the session claim after Supabase verifies the JWT.
    let sessionId: unknown;
    try {
      sessionId = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')).session_id;
    } catch { throw new UnauthorizedException(); }
    if (typeof sessionId !== 'string' || !UUID.test(sessionId)) throw new UnauthorizedException();
    return { client, sessionId };
  }

  async authenticate(bearer: string | undefined): Promise<{ terminalId: string; sessionId: string }> {
    const { client, sessionId } = await this.verifyDevice(bearer);
    const { data: terminalId, error, status } = await client.rpc('jg_terminal_id');
    if (status === 401 || status === 403) throw new UnauthorizedException();
    if (error) throw new ServiceUnavailableException('Terminal authorization unavailable');
    if (typeof terminalId !== 'string' || !UUID.test(terminalId)) throw new UnauthorizedException();
    return { terminalId, sessionId };
  }

  async listEmployees(bearer: string | undefined) {
    const { client } = await this.verifyDevice(bearer);
    const { data, error, status } = await client.rpc('jg_employee_picker');
    if (status === 401 || status === 403) throw new UnauthorizedException();
    if (error || !Array.isArray(data)) throw new ServiceUnavailableException('Terminal employee list unavailable');

    const items = data.map(item => {
      if (typeof item?.id !== 'string' || !UUID.test(item.id) ||
          typeof item.displayName !== 'string' || typeof item.hasPin !== 'boolean') {
        throw new ServiceUnavailableException('Terminal employee list unavailable');
      }
      return { id: item.id, displayName: item.displayName, hasPin: item.hasPin };
    });
    return { items };
  }

  async prepareOperation(bearer: string | undefined, type: unknown, idempotencyKey: unknown) {
    const { client } = await this.verifyDevice(bearer);
    if (type !== TERMINAL_OPERATION.type || typeof idempotencyKey !== 'string' || !UUID.test(idempotencyKey)) {
      throw new BadRequestException('Invalid operation type or idempotency key');
    }
    const { data, error, status } = await client.rpc('jg_prepare_operation', {
      p_operation_type: TERMINAL_OPERATION.type,
      p_idempotency_key: idempotencyKey,
      p_command: { kind: 'reference_check', v: 1 },
      p_correlation_id: randomUUID(),
    });
    if (status === 401 || status === 403) throw new UnauthorizedException();
    if (error?.code === 'PT409') throw new ConflictException('Idempotency key already used');
    if (error || typeof data !== 'string' || !UUID.test(data)) {
      throw new ServiceUnavailableException('Terminal operation preparation unavailable');
    }
    return { operationId: data };
  }

  async activate(bearer: string | undefined, code: unknown): Promise<{ terminalId: string; name: string }> {
    if (typeof code !== 'string' || code.length !== 64 || /[^0-9a-f]/i.test(code)) {
      throw new BadRequestException('Invalid activation code');
    }
    const { client } = await this.verifyDevice(bearer);
    const { data, error, status } = await client.rpc('jg_activate_terminal_with_name', { p_token: code.toLowerCase() });
    if (status === 401 || status === 403) throw new UnauthorizedException();
    if (error?.code === 'PT409' || error?.code === '23505') {
      throw new ConflictException('Activation code unavailable');
    }
    if (error || typeof data?.terminalId !== 'string' || !UUID.test(data.terminalId) || typeof data.name !== 'string') {
      throw new ServiceUnavailableException('Terminal activation unavailable');
    }
    return { terminalId: data.terminalId, name: data.name };
  }
}
