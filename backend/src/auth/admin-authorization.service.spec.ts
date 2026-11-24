import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AdminAuthorizationService } from './admin-authorization.service';
import { AuthService } from './auth.service';

describe('AdminAuthorizationService', () => {
  it('rejects a missing bearer without calling database', async () => {
    const auth = { verifyBearer: jest.fn().mockRejectedValue(new UnauthorizedException()) } as unknown as AuthService;
    const service = new AdminAuthorizationService(auth);
    await expect(service.requireAdmin(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('rejects anonymous users without calling database', async () => {
    const auth = { verifyBearer: jest.fn().mockResolvedValue({ id: 'test', isAnonymous: true }) } as unknown as AuthService;
    const service = new AdminAuthorizationService(auth);
    await expect(service.requireAdmin('Bearer token')).rejects.toBeInstanceOf(ForbiddenException);
  });
});
