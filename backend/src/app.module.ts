import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { TerminalModule } from './terminal/terminal.module';
import { AdminModule } from './admin/admin.module';
import { HealthController } from './health.controller';
@Module({ imports: [AuthModule, AdminModule, TerminalModule], controllers: [AppController, HealthController], providers: [AppService] })
export class AppModule {}
