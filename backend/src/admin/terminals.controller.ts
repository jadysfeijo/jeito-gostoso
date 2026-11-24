import { Body, Controller, Delete, Headers, Param, Post } from '@nestjs/common';
import { AdminOperationsService } from './admin-operations.service';
@Controller('admin/terminals')
export class TerminalsController {
  constructor(private readonly operations: AdminOperationsService) {}
  @Post() create(@Headers('authorization') token: string | undefined, @Body() body: { name?: unknown }): Promise<{ terminalId: string }> {
    return this.operations.createTerminal(token, body?.name);
  }
  @Delete(':id') revoke(@Headers('authorization') token: string | undefined, @Param('id') id: string): Promise<{ ok: true }> {
    return this.operations.revokeTerminal(token, id);
  }
}
