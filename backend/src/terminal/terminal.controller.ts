import { Controller, Get, Headers } from '@nestjs/common';
import { TerminalAuthService } from './terminal-auth.service';
@Controller('terminal')
export class TerminalController {
  constructor(private readonly auth: TerminalAuthService) {}
  @Get('me')
  me(@Headers('authorization') bearer?: string) { return this.auth.authenticate(bearer); }
}
