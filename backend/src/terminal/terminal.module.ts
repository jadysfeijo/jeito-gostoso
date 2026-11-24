import { Module } from '@nestjs/common';
import { TerminalAuthService } from './terminal-auth.service';
import { TerminalController } from './terminal.controller';
@Module({ providers: [TerminalAuthService], controllers: [TerminalController], exports: [TerminalAuthService] })
export class TerminalModule {}
