import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { AdminAuthorizationService } from './admin-authorization.service';
import { AuthService } from './auth.service';
import { createClient } from '@supabase/supabase-js';

jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));
const mockedCreateClient = createClient as jest.MockedFunction<typeof createClient>;

describe('AdminAuthorizationService RPC authorization', () => {
  const original = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_ANON_KEY };
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'test-public-key';
  });
  afterAll(() => {
    if (original.url === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = original.url;
    if (original.key === undefined) delete process.env.SUPABASE_ANON_KEY; else process.env.SUPABASE_ANON_KEY = original.key;
  });
  function service(isAnonymous: boolean, data: unknown, error: unknown = null) {
    const auth = { verifyBearer: jest.fn().mockResolvedValue({ id: 'user-1', isAnonymous }) } as unknown as AuthService;
    const rpc = jest.fn().mockResolvedValue({ data, error });
    mockedCreateClient.mockReturnValue({ rpc } as unknown as ReturnType<typeof createClient>);
    return { service: new AdminAuthorizationService(auth), rpc };
  }
  it('accepts only a strict true returned by jg_is_admin', async () => {
    const { service: s, rpc } = service(false, true);
    await expect(s.requireAdmin('Bearer valid')).resolves.toEqual({ id: 'user-1' });
    expect(rpc).toHaveBeenCalledWith('jg_is_admin');
    expect(mockedCreateClient).toHaveBeenCalledWith('https://example.supabase.co', 'test-public-key', expect.objectContaining({
      global: { headers: { Authorization: 'Bearer valid' } },
    }));
  });
  it.each([false, null, 'true', 1])('rejects non-true RPC result: %s', async value => {
    const { service: s } = service(false, value);
    await expect(s.requireAdmin('Bearer valid')).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('fails closed when the authorization RPC fails', async () => {
    const { service: s } = service(false, null, { message: 'db unavailable' });
    await expect(s.requireAdmin('Bearer valid')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
  it('never queries RPC for anonymous users', async () => {
    const { service: s, rpc } = service(true, true);
    await expect(s.requireAdmin('Bearer valid')).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });
});
