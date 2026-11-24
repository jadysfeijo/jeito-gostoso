import { BadRequestException } from '@nestjs/common';
import { AdminOperationsService } from './admin-operations.service';
import { AdminAuthorizationService } from '../auth/admin-authorization.service';
describe('AdminOperationsService', () => {
  const auth = { requireAdmin: jest.fn() } as unknown as AdminAuthorizationService;
  const service = new AdminOperationsService(auth);
  beforeEach(() => jest.clearAllMocks());
  it('rejects invalid employee names before DB access', async () => {
    await expect(service.createEmployee(undefined, '  ')).rejects.toBeInstanceOf(BadRequestException);
    expect(auth.requireAdmin).not.toHaveBeenCalled();
  });
  it('rejects unknown roles before DB access', async () => {
    await expect(service.setEmployeeRole(undefined, '00000000-0000-4000-8000-000000000000', 'superuser', true)).rejects.toBeInstanceOf(BadRequestException);
    expect(auth.requireAdmin).not.toHaveBeenCalled();
  });
  it('rejects malformed terminal ids before DB access', async () => {
    await expect(service.revokeTerminal(undefined, 'invalid')).rejects.toBeInstanceOf(BadRequestException);
    expect(auth.requireAdmin).not.toHaveBeenCalled();
  });
});
