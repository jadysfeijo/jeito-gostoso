import { Body, Controller, Get, Header, Headers, Param, Patch, Post } from '@nestjs/common';
import { AdminOperationsService } from './admin-operations.service';
@Controller('admin/employees')
export class EmployeesController {
  constructor(private readonly operations: AdminOperationsService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Headers('authorization') token: string | undefined) {
    return this.operations.listEmployees(token);
  }
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(@Headers('authorization') token: string | undefined, @Param('id') id: string) {
    return this.operations.getEmployee(token, id);
  }
  @Post() create(@Headers('authorization') token: string | undefined, @Body() body: { name?: unknown }): Promise<{ employeeId: string }> {
    return this.operations.createEmployee(token, body?.name);
  }
  @Patch(':id/active') setActive(@Headers('authorization') token: string | undefined, @Param('id') id: string, @Body() body: { active?: unknown }): Promise<{ ok: true }> {
    return this.operations.setEmployeeActive(token, id, body?.active);
  }
  @Patch(':id/role') setRole(@Headers('authorization') token: string | undefined, @Param('id') id: string, @Body() body: { role?: unknown; granted?: unknown }): Promise<{ ok: true }> {
    return this.operations.setEmployeeRole(token, id, body?.role, body?.granted);
  }
}
