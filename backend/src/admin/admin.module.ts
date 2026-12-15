import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EmployeesController } from './employees.controller';
import { TerminalsController } from './terminals.controller';
import { AdminPinController } from './admin-pin.controller';
import { AdminPinService } from './admin-pin.service';
import { AdminOperationsService } from './admin-operations.service';
import { CatalogController } from './catalog.controller';
import { StockDestinationsController } from './stock-destinations.controller';
import { StockController } from './stock.controller';
@Module({ imports: [AuthModule], controllers: [EmployeesController, TerminalsController, AdminPinController, CatalogController, StockDestinationsController, StockController], providers: [AdminOperationsService, AdminPinService] })
export class AdminModule {}
