import { BadRequestException, ForbiddenException, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { AdminOperationsService } from './admin-operations.service';
import { AdminAuthorizationService } from '../auth/admin-authorization.service';
describe('AdminOperationsService', () => {
  const auth = { requireAdmin: jest.fn() } as unknown as AdminAuthorizationService;
  const service = new AdminOperationsService(auth);
  beforeEach(() => jest.resetAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it('returns an empty collection', async () => {
    const call = jest.spyOn(service, 'call').mockResolvedValue([]);
    await expect(service.listEmployees('Bearer test')).resolves.toEqual({ items: [] });
    expect(call).toHaveBeenCalledWith('Bearer test', 'jg_admin_list_employees', {});
  });

  it('preserves cumulative roles and projects only the public fields', async () => {
    const employee = {
      id: '00000000-0000-4000-8000-000000000000',
      displayName: 'Sônia Matos',
      active: false,
      roles: ['stock_manager', 'operator'],
      hasPin: true,
    };
    jest.spyOn(service, 'call').mockResolvedValue([{ ...employee, encoded_hash: 'test-only', pin: 'test-only' }]);
    await expect(service.listEmployees('Bearer test')).resolves.toEqual({ items: [employee] });
  });

  it('rejects an unexpected database result', async () => {
    jest.spyOn(service, 'call').mockResolvedValue(null);
    await expect(service.listEmployees('Bearer test')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it.each([
    [undefined, UnauthorizedException],
    ['Bearer non-admin', ForbiddenException],
  ])('denies unauthorized list requests before the database call', async (token, exception) => {
    jest.mocked(auth.requireAdmin).mockRejectedValue(new exception());
    await expect(service.listEmployees(token)).rejects.toBeInstanceOf(exception);
    expect(auth.requireAdmin).toHaveBeenCalledWith(token);
  });
  describe('employee detail', () => {
    const id = '00000000-0000-4000-8000-000000000001';

    it('queries by id and returns the list fields for an inactive employee', async () => {
      const employee = { id, displayName: 'Sônia Matos', active: false, roles: ['operator'], hasPin: true };
      const call = jest.spyOn(service, 'call').mockResolvedValue({ ...employee, encoded_hash: 'test-only' });
      await expect(service.getEmployee('Bearer test', id)).resolves.toEqual(employee);
      expect(call).toHaveBeenCalledWith('Bearer test', 'jg_admin_get_employee', { p_employee_id: id });
    });

    it('rejects a malformed UUID after authorization without querying employee data', async () => {
      const call = jest.spyOn(service, 'call');
      await expect(service.getEmployee('Bearer test', 'invalid')).rejects.toBeInstanceOf(BadRequestException);
      expect(auth.requireAdmin).toHaveBeenCalledWith('Bearer test');
      expect(call).not.toHaveBeenCalled();
    });

    it('returns not found for an absent employee', async () => {
      jest.spyOn(service, 'call').mockResolvedValue(null);
      await expect(service.getEmployee('Bearer test', id)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects an unexpected detail payload', async () => {
      jest.spyOn(service, 'call').mockResolvedValue([]);
      await expect(service.getEmployee('Bearer test', id)).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it.each([
      [undefined, UnauthorizedException],
      ['Bearer non-admin', ForbiddenException],
    ])('requires admin authorization for both valid and malformed IDs', async (token, exception) => {
      jest.mocked(auth.requireAdmin).mockRejectedValue(new exception());
      await expect(service.getEmployee(token, id)).rejects.toBeInstanceOf(exception);
      await expect(service.getEmployee(token, 'invalid')).rejects.toBeInstanceOf(exception);
      expect(auth.requireAdmin).toHaveBeenCalledTimes(2);
    });
  });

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
