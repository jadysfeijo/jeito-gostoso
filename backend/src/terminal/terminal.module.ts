import { Module } from '@nestjs/common';
import { TerminalConfirmationService } from './terminal-confirmation.service';
import { TerminalOperationsController } from './terminal-operations.controller';
import { TerminalAuthService } from './terminal-auth.service';
import { TerminalController } from './terminal.controller';
@Module({ providers: [TerminalAuthService, TerminalConfirmationService], controllers: [TerminalController, TerminalOperationsController], exports: [TerminalAuthService] })
export class TerminalModule {}
