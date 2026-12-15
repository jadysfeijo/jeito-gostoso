import { Body, CallHandler, Controller, ExecutionContext, Get, Headers, HttpCode, Injectable, NestInterceptor, Param, Patch, Post, UseInterceptors } from '@nestjs/common';
import { AdminOperationsService } from './admin-operations.service';

@Injectable()
class NoStoreInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    context.switchToHttp().getResponse().header('Cache-Control', 'no-store');
    return next.handle();
  }
}

@Controller('admin/stock/destinations')
@UseInterceptors(NoStoreInterceptor)
export class StockDestinationsController {
  constructor(private readonly operations: AdminOperationsService) {}
  @Get() list(@Headers('authorization') token?: string) { return this.operations.listStockDestinations(token); }
  @Post() @HttpCode(201) create(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') key: string | undefined, @Headers('x-correlation-id') correlation: string | undefined, @Body() body: unknown) {
    return this.operations.createStockDestination(token, body, key, correlation);
  }
  @Patch(':id') update(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') key: string | undefined, @Headers('x-correlation-id') correlation: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.operations.updateStockDestination(token, id, body, key, correlation);
  }
}
