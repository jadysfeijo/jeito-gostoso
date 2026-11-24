import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
describe('AuthService', () => {
  const service = new AuthService();
  it('rejects missing bearer', async () => {
    await expect(service.verifyBearer(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('rejects malformed bearer', async () => {
    await expect(service.verifyBearer('Basic xyz')).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
