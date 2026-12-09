import { BadRequestException, ConflictException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { TerminalAuthService } from './terminal-auth.service';
import { createClient } from '@supabase/supabase-js';
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));
const mocked = createClient as jest.MockedFunction<typeof createClient>;
describe('TerminalAuthService', () => {
  const service = new TerminalAuthService();
  const oldUrl = process.env.SUPABASE_URL, oldKey = process.env.SUPABASE_ANON_KEY;
  beforeEach(() => { jest.clearAllMocks(); process.env.SUPABASE_URL = 'https://example.supabase.co'; process.env.SUPABASE_ANON_KEY = 'test'; });
  afterAll(() => {
    if (oldUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_ANON_KEY; else process.env.SUPABASE_ANON_KEY = oldKey;
  });
  it('rejects missing bearer without contacting Supabase', async () => {
    await expect(service.authenticate(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(mocked).not.toHaveBeenCalled();
  });
  it('rejects bearer without valid terminal mapping', async () => {
    mocked.mockReturnValue({ auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'user', is_anonymous: false } }, error: null }) }, rpc: jest.fn().mockResolvedValue({ data: null, error: null }) } as unknown as ReturnType<typeof createClient>);
    await expect(service.authenticate('Bearer opaque')).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('rejects non-anonymous sessions', async () => {
    mocked.mockReturnValue({ auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'user', is_anonymous: false } }, error: null }) }, rpc: jest.fn() } as unknown as ReturnType<typeof createClient>);
    await expect(service.authenticate('Bearer opaque')).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('accepts only a verified anonymous terminal with a matching session claim', async () => {
    const terminalId = '00000000-0000-4000-8000-000000000001';
    const sessionId = '00000000-0000-4000-8000-000000000002';
    const claims = Buffer.from(JSON.stringify({ session_id: sessionId, is_anonymous: true })).toString('base64url');
    const rpc = jest.fn().mockResolvedValue({ data: terminalId, error: null });
    mocked.mockReturnValue({ auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'terminal', is_anonymous: true } }, error: null }) }, rpc } as unknown as ReturnType<typeof createClient>);
    await expect(service.authenticate('Bearer x.' + claims + '.sig')).resolves.toEqual({ terminalId, sessionId });
    expect(rpc).toHaveBeenCalledWith('jg_terminal_id');
  });
  it('rejects a verified terminal bearer without session_id', async () => {
    const claims = Buffer.from(JSON.stringify({ is_anonymous: true })).toString('base64url');
    mocked.mockReturnValue({ auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'terminal', is_anonymous: true } }, error: null }) }, rpc: jest.fn().mockResolvedValue({ data: '00000000-0000-4000-8000-000000000001', error: null }) } as unknown as ReturnType<typeof createClient>);
    await expect(service.authenticate('Bearer x.' + claims + '.sig')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  describe('activate', () => {
    const code = 'AF'.repeat(32);
    const terminalId = '00000000-0000-4000-8000-000000000001';
    const sessionId = '00000000-0000-4000-8000-000000000002';
    const claims = Buffer.from(JSON.stringify({ session_id: sessionId })).toString('base64url');
    const bearer = 'Bearer x.' + claims + '.sig';

    function mockDevice(rpc: jest.Mock, authError: unknown = null) {
      const auth = { getUser: jest.fn().mockResolvedValue({
        data: { user: { is_anonymous: true } }, error: authError,
      }) };
      mocked.mockReturnValue({ auth, rpc } as unknown as ReturnType<typeof createClient>);
    }

    it('rejects malformed codes before calling Auth', async () => {
      await expect(service.activate(bearer, code.slice(1) + '\n')).rejects.toBeInstanceOf(BadRequestException);
      expect(mocked).not.toHaveBeenCalled();
    });

    it('normalizes manual input and returns only the terminal identifier and name', async () => {
      const rpc = jest.fn().mockResolvedValue({ data: { terminalId, name: 'Kitchen', extra: true } });
      mockDevice(rpc);
      await expect(service.activate(bearer, code)).resolves.toEqual({ terminalId, name: 'Kitchen' });
      expect(rpc).toHaveBeenCalledWith('jg_activate_terminal_with_name', { p_token: code.toLowerCase() });
    });

    it.each([
      ['PT409', ConflictException],
      ['23505', ConflictException],
      ['08006', ServiceUnavailableException],
    ])('sanitizes database error %s', async (errorCode, exception) => {
      mockDevice(jest.fn().mockResolvedValue({ error: { code: errorCode, message: 'private detail' } }));
      const activation = service.activate(bearer, code);
      await expect(activation).rejects.toBeInstanceOf(exception);
      await expect(activation).rejects.not.toThrow('private detail');
    });

    it('[API-TERM-SESSION-AC04] returns 503 when Auth cannot verify the device due to an outage', async () => {
      const rpc = jest.fn();
      mockDevice(rpc, { status: 503 });
      await expect(service.activate(bearer, code)).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(rpc).not.toHaveBeenCalled();
    });
  });

});
