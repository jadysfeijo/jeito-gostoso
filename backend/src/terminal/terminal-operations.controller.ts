import { Body, Controller, Headers, Post } from '@nestjs/common';
import { TerminalConfirmationService } from './terminal-confirmation.service';
@Controller('terminal/operations')
export class TerminalOperationsController {
  constructor(private readonly confirmation: TerminalConfirmationService) {}
  @Post('confirm')
  confirm(@Headers('authorization') bearer: string | undefined, @Body() body: { operationId?: unknown; employeeId?: unknown; pin?: unknown }) {
    return this.confirmation.confirm(bearer, body?.operationId, body?.employeeId, body?.pin);
  }
}
