import { Body, Controller, Get, Header, Headers, HttpCode, Post } from '@nestjs/common';
import { TerminalConfirmationService } from './terminal-confirmation.service';
import { TERMINAL_OPERATION, STOCK_OPERATIONS, TerminalAuthService } from './terminal-auth.service';

@Controller('terminal/operations')
export class TerminalOperationsController {
  constructor(
    private readonly confirmation: TerminalConfirmationService,
    private readonly auth: TerminalAuthService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Headers('authorization') bearer?: string) {
    await this.auth.authenticate(bearer);
    return { items: [TERMINAL_OPERATION, ...STOCK_OPERATIONS] };
  }

  @Post('prepare')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  prepare(@Headers('authorization') bearer: string | undefined, @Body() body: { type?: unknown; idempotencyKey?: unknown; command?: unknown }) {
    return this.auth.prepareOperation(bearer, body?.type, body?.idempotencyKey, body?.command);
  }

  @Post('confirm')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  confirm(@Headers('authorization') bearer: string | undefined, @Body() body: { operationId?: unknown; employeeId?: unknown; pin?: unknown }) {
    return this.confirmation.confirm(bearer, body?.operationId, body?.employeeId, body?.pin);
  }
}
