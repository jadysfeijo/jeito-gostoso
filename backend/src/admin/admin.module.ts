import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EmployeesController } from './employees.controller';
import { TerminalsController } from './terminals.controller';
import { AdminOperationsService } from './admin-operations.service';
@Module({ imports: [AuthModule], controllers: [EmployeesController, TerminalsController], providers: [AdminOperationsService] })
export class AdminModule {}
