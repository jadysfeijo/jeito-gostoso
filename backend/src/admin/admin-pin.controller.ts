import { Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import { AdminPinService } from './admin-pin.service';

@Controller('admin/employees/:id/pin')
export class AdminPinController {
  constructor(private readonly pins: AdminPinService) {}
  @Get()
  status(@Headers('authorization') bearer: string | undefined, @Param('id') id: string) {
    return this.pins.status(bearer, id);
  }
  @Post()
  save(@Headers('authorization') bearer: string | undefined, @Param('id') id: string, @Body() body: { pin?: unknown; confirmation?: unknown }) {
    return this.pins.save(bearer, id, body?.pin, body?.confirmation);
  }
}
