import { Body, Controller, Get, Header, Headers, HttpCode, Post } from '@nestjs/common';
import { TerminalAuthService } from './terminal-auth.service';

@Controller('terminal')
export class TerminalController {
  constructor(private readonly auth: TerminalAuthService) {}

  @Post('activate')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  activate(@Headers('authorization') bearer: string | undefined, @Body() body: { code?: unknown } | undefined) {
    return this.auth.activate(bearer, body?.code);
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@Headers('authorization') bearer?: string) { return this.auth.authenticate(bearer); }
}
