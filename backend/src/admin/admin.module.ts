import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EmployeesController } from './employees.controller';
import { TerminalsController } from './terminals.controller';
import { AdminPinController } from './admin-pin.controller';
import { AdminPinService } from './admin-pin.service';
import { AdminOperationsService } from './admin-operations.service';
import { CatalogController } from './catalog.controller';
@Module({ imports: [AuthModule], controllers: [EmployeesController, TerminalsController, AdminPinController, CatalogController], providers: [AdminOperationsService, AdminPinService] })
export class AdminModule {}
