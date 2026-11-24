import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AdminAuthorizationService } from './admin-authorization.service';
import { AdminController } from './admin.controller';
@Module({ controllers: [AuthController, AdminController], providers: [AuthService, AdminAuthorizationService], exports: [AuthService, AdminAuthorizationService] })
export class AuthModule {}
