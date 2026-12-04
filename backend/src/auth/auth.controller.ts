import { Controller, Get, Headers } from '@nestjs/common';
import { AuthService, VerifiedIdentity } from './auth.service';
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Get('me') me(@Headers('authorization') authorization?: string): Promise<VerifiedIdentity> {
    return this.auth.verifyBearer(authorization);
  }
}
