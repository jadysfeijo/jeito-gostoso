import { UnauthorizedException } from '@nestjs/common';
import { pbkdf2Sync } from 'node:crypto';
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
  function mockPreparedOperation(storedPin: string, admitted = true, operationTerminal = terminalId) {
    const salt = Buffer.alloc(16, 1);
    const hash = pbkdf2Sync(storedPin + 'pepper-test', salt, 600000, 32, 'sha256');
    const rpc = jest.fn(async (name: string, _params: unknown) => {
      switch (name) {
        case 'jg_admit_pin_attempt': return { data: [{ admitted }] };
        case 'jg_server_get_pin_credential': return { data: [{
          pepper_version: 1, credential_version: 2,
          encoded_hash: `pbkdf2-sha256$600000$${salt.toString('base64')}$${hash.toString('base64')}`,
        }] };
        case 'jg_record_pin_failure': return {};
        case 'jg_execute_reference_check': return { data: operationId };
        default: throw new Error(name);
      }
    });
    const operation = {
      id: operationId, operation_type: 'jg_reference_check', command: { kind: 'reference_check', v: 1 },
      command_hash: 'a'.repeat(64), version: 1, terminal_id: operationTerminal, session_id: sessionId, state: 'prepared',
    };
    client.mockReturnValue({
      rpc,
      from: (table: string) => ({
        select: () => ({
          eq: () => table === 'employee_roles' ? { data: [{ role: 'operator' }] } : {
            maybeSingle: async () => ({ data: operation }),
          },
        }),
      }),
    } as unknown as ReturnType<typeof createClient>);
    return rpc;
  }

  it('admits a four-digit PIN with a leading zero and returns only the operation ID', async () => {
    const rpc = mockPreparedOperation('0123');
    await expect(service.confirm('Bearer token', operationId, employeeId, '0123')).resolves.toEqual({ ok: true, operationId });
    expect(rpc).toHaveBeenNthCalledWith(3, 'jg_execute_reference_check', expect.objectContaining({ p_credential_version: 2 }));
  });

  it('records failures for legacy PINs and their four-digit prefixes', async () => {
    const rpc = mockPreparedOperation('012345');
    for (const pin of ['012345', '0123', '０１２３', '0123\n']) {
      await expect(service.confirm('Bearer token', operationId, employeeId, pin)).resolves.toEqual({ ok: false, reason: 'denied' });
    }
    const scopes = rpc.mock.calls[0][1];
    expect(scopes).toEqual({
      p_employee_hash: expect.stringMatching(/^[0-9a-f]{64}$/),
      p_terminal_hash: expect.stringMatching(/^[0-9a-f]{64}$/),
      p_origin_hash: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(new Set(Object.values(scopes as Record<string, string>)).size).toBe(3);
    expect(rpc.mock.calls.filter(([name]) => name === 'jg_record_pin_failure')).toEqual(
      Array.from({ length: 4 }, () => ['jg_record_pin_failure', scopes]),
    );
    expect(rpc.mock.calls.some(([name]) => name === 'jg_execute_reference_check')).toBe(false);
  });

  it('stops concurrent denied admissions before reading credentials and shares the origin bucket', async () => {
    const rpc = mockPreparedOperation('0123', false);
    const anotherEmployee = 'abcdef00-0000-4000-8000-000000000002';
    const results = await Promise.all([employeeId, anotherEmployee, anotherEmployee.toUpperCase()].map(id =>
      service.confirm('Bearer token', operationId, id, '0123')));
    expect(results).toEqual(Array.from({ length: 3 }, () => ({ ok: false, reason: 'denied' })));
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(Array(3).fill('jg_admit_pin_attempt'));
    const [first, second, third] = rpc.mock.calls.map(([, args]) => args as Record<string, string>);
    expect(second.p_employee_hash).not.toBe(first.p_employee_hash);
    expect(second.p_terminal_hash).toBe(first.p_terminal_hash);
    expect(second.p_origin_hash).toBe(first.p_origin_hash);
    expect(third).toEqual(second);
  });

  it('keeps the origin bucket per terminal so one terminal cannot lock out the others', async () => {
    const otherTerminal = '00000000-0000-4000-8000-000000000009';
    const rpc = mockPreparedOperation('0123', false);
    await service.confirm('Bearer token', operationId, employeeId, '0123');
    auth.authenticate.mockResolvedValue({ terminalId: otherTerminal, sessionId });
    const other = mockPreparedOperation('0123', false, otherTerminal);
    await service.confirm('Bearer token', operationId, employeeId, '0123');
    const first = rpc.mock.calls[0][1] as Record<string, string>;
    const second = other.mock.calls[0][1] as Record<string, string>;
    expect(second.p_employee_hash).toBe(first.p_employee_hash);
    expect(second.p_terminal_hash).not.toBe(first.p_terminal_hash);
    expect(second.p_origin_hash).not.toBe(first.p_origin_hash);
  });

  it('rejects malformed IDs before touching auth or the database', async () => {
    await expect(service.confirm('Bearer token', 'invalid', employeeId, '0123')).resolves.toEqual({ ok: false, reason: 'denied' });
    expect(auth.authenticate).not.toHaveBeenCalled();
    expect(client).not.toHaveBeenCalled();
  });
  it('maps rejected terminal sessions to the neutral denial', async () => {
    auth.authenticate.mockRejectedValue(new UnauthorizedException());
    await expect(service.confirm('Bearer token', operationId, employeeId, '0123')).resolves.toEqual({ ok: false, reason: 'denied' });
    expect(client).not.toHaveBeenCalled();
  });

  it('does not retry or log an uncertain domain write', async () => {
    const rpc = mockPreparedOperation('0123');
    const stdout = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      const implementation = rpc.getMockImplementation()!;
      rpc.mockImplementation(async (name, args) => {
        if (name === 'jg_execute_reference_check') throw new Error('sensitive upstream error');
        return implementation(name, args);
      });
      await expect(service.confirm('Bearer token', operationId, employeeId, '0123'))
        .resolves.toEqual({ ok: false, reason: 'unavailable' });
      expect(rpc.mock.calls.filter(([name]) => name === 'jg_execute_reference_check')).toHaveLength(1);
      expect(stdout).not.toHaveBeenCalled();
      expect(stderr).not.toHaveBeenCalled();
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }
  });

  it('fails closed when the terminal cannot authenticate', async () => {
    auth.authenticate.mockRejectedValue(new Error('denied'));
    await expect(service.confirm('Bearer token', operationId, employeeId, '0123')).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(client).not.toHaveBeenCalled();
  });
  it('rejects already consumed operations without attempting PIN admission or domain execution', async () => {
    const rpc = jest.fn();
    const maybeSingle = jest.fn().mockResolvedValue({ data: {
      id: operationId, operation_type: 'jg_reference_check', command: { kind: 'reference_check', v: 1 },
      command_hash: 'a'.repeat(64), version: 1, terminal_id: terminalId, session_id: sessionId, state: 'completed',
    }, error: null });
    client.mockReturnValue({ rpc, from: jest.fn().mockReturnValue({ select: jest.fn().mockReturnValue({ eq: jest.fn().mockReturnValue({ maybeSingle }) }) }) } as unknown as ReturnType<typeof createClient>);
    await expect(service.confirm('Bearer token', operationId, employeeId, '0123')).resolves.toEqual({ ok: false, reason: 'denied' });
    expect(rpc).not.toHaveBeenCalled();
  });
  it('rejects an operation bound to another terminal', async () => {
    const rpc = jest.fn();
    const maybeSingle = jest.fn().mockResolvedValue({ data: {
      id: operationId, operation_type: 'jg_reference_check', command: { kind: 'reference_check', v: 1 },
      command_hash: 'a'.repeat(64), version: 1, terminal_id: employeeId, session_id: sessionId, state: 'prepared',
    }, error: null });
    client.mockReturnValue({ rpc, from: jest.fn().mockReturnValue({ select: jest.fn().mockReturnValue({ eq: jest.fn().mockReturnValue({ maybeSingle }) }) }) } as unknown as ReturnType<typeof createClient>);
    await expect(service.confirm('Bearer token', operationId, employeeId, '0123')).resolves.toEqual({ ok: false, reason: 'denied' });
    expect(rpc).not.toHaveBeenCalled();
  });
});
