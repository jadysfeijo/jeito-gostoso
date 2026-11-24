import { Controller, Get, Headers } from '@nestjs/common';
import { AdminAuthorizationService } from './admin-authorization.service';
@Controller('admin')
export class AdminController {
  constructor(private readonly authorization: AdminAuthorizationService) {}
  @Get('me') me(@Headers('authorization') authorization?: string): Promise<{ id: string }> {
    return this.authorization.requireAdmin(authorization);
  }
}
