import { Body, Controller, Delete, Get, Header, Headers, Param, Post, Query } from '@nestjs/common';
import { AdminOperationsService } from './admin-operations.service';
@Controller('admin/terminals')
export class TerminalsController {
  constructor(private readonly operations: AdminOperationsService) {}
  @Get()
  list(@Headers('authorization') token: string | undefined, @Query('search') search: unknown, @Query('status') status: unknown) {
    return this.operations.listTerminals(token, search, status);
  }
  @Get(':id')
  detail(@Headers('authorization') token: string | undefined, @Param('id') id: string) {
    return this.operations.getTerminal(token, id);
  }
  @Post()
  @Header('Cache-Control', 'no-store')
  create(@Headers('authorization') token: string | undefined, @Body() body: { name?: unknown }): Promise<{ terminalId: string; activationCode: string; expiresAt: string }> {
    return this.operations.createTerminal(token, body?.name);
  }
  @Delete(':id') revoke(@Headers('authorization') token: string | undefined, @Param('id') id: string): Promise<{ ok: true }> {
    return this.operations.revokeTerminal(token, id);
  }
}
