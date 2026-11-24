import { Injectable, UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';

export interface VerifiedIdentity { id: string; isAnonymous: boolean; }
@Injectable()
export class AuthService {
  async verifyBearer(authorization: string | undefined): Promise<VerifiedIdentity> {
    if (!authorization || !/^Bearer [^\s]+$/i.test(authorization)) throw new UnauthorizedException();
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_ANON_KEY;
    if (!url || !key) throw new ServiceUnavailableException('Authentication is not configured');
    const token = authorization.slice(7);
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) throw new UnauthorizedException();
    return { id: data.user.id, isAnonymous: data.user.is_anonymous === true };
  }
}
