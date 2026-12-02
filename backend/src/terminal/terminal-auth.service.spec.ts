import { UnauthorizedException } from '@nestjs/common';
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

});
