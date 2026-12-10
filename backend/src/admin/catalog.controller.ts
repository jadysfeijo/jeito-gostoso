import { Body, CallHandler, Controller, ExecutionContext, Get, Headers, HttpCode, Injectable, NestInterceptor, Param, Patch, Post, UseInterceptors } from '@nestjs/common';
import { AdminOperationsService } from './admin-operations.service';

type ReferenceBody = { name?: unknown; active?: unknown };

@Injectable()
class CatalogNoStoreInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    context.switchToHttp().getResponse().header('Cache-Control', 'no-store');
    return next.handle();
  }
}

@Controller('admin/catalog')
@UseInterceptors(CatalogNoStoreInterceptor)
export class CatalogController {
  constructor(private readonly operations: AdminOperationsService) {}

  @Get('categories')
  categories(@Headers('authorization') token: string | undefined) {
    return this.operations.listCatalogReferences(token, 'categories');
  }

  @Get('brands')
  brands(@Headers('authorization') token: string | undefined) {
    return this.operations.listCatalogReferences(token, 'brands');
  }

  @Post('categories')
  @HttpCode(201)
  createCategory(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Body() body: ReferenceBody) {
    return this.operations.createCatalogReference(token, 'category', body, idempotencyKey, correlationId);
  }

  @Post('brands')
  @HttpCode(201)
  createBrand(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Body() body: ReferenceBody) {
    return this.operations.createCatalogReference(token, 'brand', body, idempotencyKey, correlationId);
  }

  @Patch('categories/:id')
  updateCategory(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Param('id') id: string, @Body() body: ReferenceBody) {
    return this.operations.updateCatalogReference(token, 'category', id, body, idempotencyKey, correlationId);
  }

  @Patch('brands/:id')
  updateBrand(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Param('id') id: string, @Body() body: ReferenceBody) {
    return this.operations.updateCatalogReference(token, 'brand', id, body, idempotencyKey, correlationId);
  }
}
