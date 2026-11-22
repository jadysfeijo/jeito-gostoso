import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly service: AppService) {}

  @Get('health')
  health(): { status: string; service: string } {
    return this.service.health();
  }

  @Get('version')
  version(): { version: string } {
    return { version: '0.1.0' };
  }
}
