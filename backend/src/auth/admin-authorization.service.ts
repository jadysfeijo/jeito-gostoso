import { ForbiddenException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { AuthService } from './auth.service';

/** Admin status is granted only by the existing DB RPC under the caller JWT. */
@Injectable()
export class AdminAuthorizationService {
  constructor(private readonly auth: AuthService) {}
  async requireAdmin(authorization: string | undefined): Promise<{ id: string }> {
    const identity = await this.auth.verifyBearer(authorization);
    if (identity.isAnonymous) throw new ForbiddenException();
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_ANON_KEY;
    if (!url || !key) throw new ServiceUnavailableException('Authorization is not configured');
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization! } },
    });
    const { data, error } = await client.rpc('jg_is_admin');
    if (error) throw new ServiceUnavailableException('Authorization check unavailable');
    if (data !== true) throw new ForbiddenException();
    return { id: identity.id };
  }
}
