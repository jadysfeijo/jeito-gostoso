import { TerminalConfirmationService } from './terminal-confirmation.service';
import { TerminalAuthService } from './terminal-auth.service';
import { createClient } from '@supabase/supabase-js';
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));
const client = createClient as jest.MockedFunction<typeof createClient>;
const operationId = '00000000-0000-4000-8000-000000000001';
const employeeId = '00000000-0000-4000-8000-000000000002';
const terminalId = '00000000-0000-4000-8000-000000000003';
const sessionId = '00000000-0000-4000-8000-000000000004';
describe('TerminalConfirmationService', () => {
  const auth = { authenticate: jest.fn() };
  const service = new TerminalConfirmationService(auth as unknown as TerminalAuthService);
  const saved = { ...process.env };
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'public-test';
    process.env.JG_SUPABASE_SERVICE_KEY = 'private-test';
    process.env.PIN_PEPPER_V1 = 'pepper-test';
    process.env.ATTEMPT_HMAC_KEY = 'attempt-test';
    auth.authenticate.mockResolvedValue({ terminalId, sessionId });
  });
  afterAll(() => { process.env = saved; });
  it('rejects malformed IDs before touching auth or the database', async () => {
    await expect(service.confirm('Bearer token', 'invalid', employeeId, '123456')).resolves.toEqual({ ok: false, reason: 'denied' });
    expect(auth.authenticate).not.toHaveBeenCalled();
    expect(client).not.toHaveBeenCalled();
  });
  it('fails closed when the terminal cannot authenticate', async () => {
    auth.authenticate.mockRejectedValue(new Error('denied'));
    await expect(service.confirm('Bearer token', operationId, employeeId, '123456')).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(client).not.toHaveBeenCalled();
  });
  it('rejects already consumed operations without attempting PIN admission or domain execution', async () => {
    const rpc = jest.fn();
    const maybeSingle = jest.fn().mockResolvedValue({ data: {
      id: operationId, operation_type: 'jg_reference_check', command: { kind: 'reference_check', v: 1 },
      command_hash: 'a'.repeat(64), version: 1, terminal_id: terminalId, session_id: sessionId, state: 'completed',
    }, error: null });
    client.mockReturnValue({ rpc, from: jest.fn().mockReturnValue({ select: jest.fn().mockReturnValue({ eq: jest.fn().mockReturnValue({ maybeSingle }) }) }) } as unknown as ReturnType<typeof createClient>);
    await expect(service.confirm('Bearer token', operationId, employeeId, '123456')).resolves.toEqual({ ok: false, reason: 'denied' });
    expect(rpc).not.toHaveBeenCalled();
  });
  it('rejects an operation bound to another terminal', async () => {
    const rpc = jest.fn();
    const maybeSingle = jest.fn().mockResolvedValue({ data: {
      id: operationId, operation_type: 'jg_reference_check', command: { kind: 'reference_check', v: 1 },
      command_hash: 'a'.repeat(64), version: 1, terminal_id: employeeId, session_id: sessionId, state: 'prepared',
    }, error: null });
    client.mockReturnValue({ rpc, from: jest.fn().mockReturnValue({ select: jest.fn().mockReturnValue({ eq: jest.fn().mockReturnValue({ maybeSingle }) }) }) } as unknown as ReturnType<typeof createClient>);
    await expect(service.confirm('Bearer token', operationId, employeeId, '123456')).resolves.toEqual({ ok: false, reason: 'denied' });
    expect(rpc).not.toHaveBeenCalled();
  });
});
