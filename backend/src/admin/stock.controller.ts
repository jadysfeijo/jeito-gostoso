import { CallHandler, Controller, ExecutionContext, Get, Headers, Injectable, NestInterceptor, Param, Query, UseInterceptors } from '@nestjs/common';
import { AdminOperationsService } from './admin-operations.service';

@Injectable()
class StockNoStoreInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    context.switchToHttp().getResponse().header('Cache-Control', 'no-store');
    return next.handle();
  }
}

@Controller('admin/stock')
@UseInterceptors(StockNoStoreInterceptor)
export class StockController {
  constructor(private readonly operations: AdminOperationsService) {}

  @Get()
  stock(@Headers('authorization') token: string | undefined, @Query() query: Record<string, unknown>) {
    return this.operations.listStock(token, query);
  }

  @Get('movements')
  movements(@Headers('authorization') token: string | undefined, @Query() query: Record<string, unknown>) {
    return this.operations.listStockMovements(token, query);
  }

  @Get('movements/:id')
  movement(@Headers('authorization') token: string | undefined, @Param('id') id: string) {
    return this.operations.getStockMovement(token, id);
  }
}
