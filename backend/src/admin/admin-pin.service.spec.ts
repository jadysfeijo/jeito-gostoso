import { AdminPinService } from './admin-pin.service';
import { AdminAuthorizationService } from '../auth/admin-authorization.service';
import { createClient } from '@supabase/supabase-js';

jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));
const clientMock = createClient as jest.MockedFunction<typeof createClient>;
const id = '00000000-0000-4000-8000-000000000001';
const original = { url: process.env.SUPABASE_URL, anon: process.env.SUPABASE_ANON_KEY, service: process.env.JG_SUPABASE_SERVICE_KEY, pepper: process.env.PIN_PEPPER_V1 };
describe('AdminPinService', () => {
  const authorize = jest.fn();
  const service = new AdminPinService({ requireAdmin: authorize } as unknown as AdminAuthorizationService);
  let adminRpc: jest.Mock, privilegedRpc: jest.Mock;
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'public-test';
    process.env.JG_SUPABASE_SERVICE_KEY = 'service-test';
    process.env.PIN_PEPPER_V1 = 'test-only-pepper';
    authorize.mockResolvedValue({ id });
    adminRpc = jest.fn().mockResolvedValue({ data: id, error: null });
    privilegedRpc = jest.fn().mockResolvedValue({ data: 2, error: null });
    clientMock.mockImplementation((_url, key) => ({ rpc: key === 'public-test' ? adminRpc : privilegedRpc }) as unknown as ReturnType<typeof createClient>);
  });
  afterAll(() => {
    for (const [key, value] of Object.entries({ SUPABASE_URL: original.url, SUPABASE_ANON_KEY: original.anon, JG_SUPABASE_SERVICE_KEY: original.service, PIN_PEPPER_V1: original.pepper })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  it('denies invalid PIN and mismatch without creating tickets', async () => {
    for (const pin of ['123', '12345', '123456', '０１２３', '0123\n', 1234]) {
      await expect(service.save('Bearer test', id, pin, pin)).resolves.toEqual({ ok: false, reason: 'invalid_pin' });
    }
    await expect(service.save('Bearer test', id, '0123', '0124')).resolves.toEqual({ ok: false, reason: 'invalid_pin' });
    expect(adminRpc).not.toHaveBeenCalled();
    expect(privilegedRpc).not.toHaveBeenCalled();
  });
  it('fails closed for non-admin before any privileged RPC', async () => {
    authorize.mockRejectedValue(new Error('denied'));
    await expect(service.save('Bearer test', id, '0123', '0123')).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(clientMock).not.toHaveBeenCalled();
  });
  it('does not expose the stored credential when reading status', async () => {
    privilegedRpc.mockResolvedValue({ data: [{ credential_version: 4, encoded_hash: 'secret' }], error: null });
    await expect(service.status('Bearer test', id)).resolves.toEqual({ ok: true, configured: true, credentialVersion: 4 });
    expect(privilegedRpc).toHaveBeenCalledWith('jg_server_get_pin_credential', { p_employee_id: id });
  });
  it('does not execute credential update when ticket issuance fails', async () => {
    adminRpc.mockResolvedValue({ data: null, error: { message: 'expired' } });
    await expect(service.save('Bearer test', id, '0123', '0123')).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(privilegedRpc).not.toHaveBeenCalled();
  });
  it('returns only the version after saving a PIN with a leading zero', async () => {
    await expect(service.save('Bearer test', id, '0123', '0123')).resolves.toEqual({ ok: true, credentialVersion: 2 });
    expect(privilegedRpc).toHaveBeenCalledWith('jg_server_set_employee_pin', {
      p_ticket_id: id,
      p_encoded_hash: expect.stringMatching(/^pbkdf2-sha256\$600000\$/),
      p_pepper_version: 1,
    });
  });
  it('does not retry uncertain writes', async () => {
    privilegedRpc.mockResolvedValue({ data: null, error: { message: 'timeout' } });
    await expect(service.save('Bearer test', id, '0123', '0123')).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(adminRpc).toHaveBeenCalledTimes(1);
    expect(privilegedRpc).toHaveBeenCalledTimes(1);
  });
});
