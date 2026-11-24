import { Injectable, UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Terminal JWT is independent from the administrator JWT. */
@Injectable()
export class TerminalAuthService {
  async authenticate(bearer: string | undefined): Promise<{ terminalId: string; sessionId: string }> {
    if (!bearer || !/^Bearer [^\s]+$/.test(bearer)) throw new UnauthorizedException();
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
    if (!url || !key) throw new ServiceUnavailableException('Terminal authorization unavailable');
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: bearer } },
    });
    const { data: identity, error: authError } = await client.auth.getUser(bearer.slice(7));
    if (authError || !identity.user || identity.user.is_anonymous !== true) throw new UnauthorizedException();
    const { data: terminalId, error } = await client.rpc('jg_terminal_id');
    if (error || typeof terminalId !== 'string' || !UUID.test(terminalId)) throw new UnauthorizedException();
    // Do not trust an unverified client-provided session id.
    const tokenPart = bearer.slice(7).split('.')[1];
    let sessionId: unknown;
    try {
      if (!tokenPart) throw new Error();
      const claims = JSON.parse(Buffer.from(tokenPart, 'base64url').toString('utf8')) as Record<string, unknown>;
      sessionId = claims.session_id;
    } catch { throw new UnauthorizedException(); }
    if (typeof sessionId !== 'string' || !UUID.test(sessionId)) throw new UnauthorizedException();
    return { terminalId, sessionId };
  }
}
