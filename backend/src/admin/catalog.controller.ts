import { Body, CallHandler, Controller, ExecutionContext, Get, Headers, HttpCode, Injectable, NestInterceptor, Param, Patch, Post, Query, UseInterceptors } from '@nestjs/common';
import { AdminOperationsService } from './admin-operations.service';

type ReferenceBody = { name?: unknown; active?: unknown };
type ProductBody = Record<string, unknown>;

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

  @Get('locations')
  locations(@Headers('authorization') token: string | undefined) {
    return this.operations.listStorageLocations(token);
  }

  @Post('locations')
  @HttpCode(201)
  createLocation(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Body() body: ProductBody) {
    return this.operations.createStorageLocation(token, body, idempotencyKey, correlationId);
  }

  @Patch('locations/:id')
  updateLocation(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Param('id') id: string, @Body() body: ProductBody) {
    return this.operations.updateStorageLocation(token, id, body, idempotencyKey, correlationId);
  }

  @Get('products')
  products(@Headers('authorization') token: string | undefined, @Query() query: Record<string, unknown>) {
    return this.operations.listProducts(token, query);
  }

  @Get('products/:id')
  product(@Headers('authorization') token: string | undefined, @Param('id') id: string) {
    return this.operations.getProduct(token, id);
  }

  @Post('products')
  @HttpCode(201)
  createProduct(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Body() body: ProductBody) {
    return this.operations.createProduct(token, body, idempotencyKey, correlationId);
  }

  @Patch('products/:id')
  updateProduct(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Param('id') id: string, @Body() body: ProductBody) {
    return this.operations.updateProduct(token, id, body, idempotencyKey, correlationId);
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

  @Post('presentations')
  @HttpCode(201)
  createPresentation(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Body() body: ProductBody) {
    return this.operations.createPresentation(token, body, idempotencyKey, correlationId);
  }

  @Patch('presentations/:id')
  updatePresentation(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Param('id') id: string, @Body() body: ProductBody) {
    return this.operations.updatePresentation(token, id, body, idempotencyKey, correlationId);
  }

  @Post('presentations/:id/barcodes')
  @HttpCode(201)
  createBarcode(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Param('id') id: string, @Body() body: ProductBody) {
    return this.operations.createBarcode(token, id, body, idempotencyKey, correlationId);
  }

  @Patch('barcodes/:id')
  updateBarcode(@Headers('authorization') token: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Headers('x-correlation-id') correlationId: string | undefined, @Param('id') id: string, @Body() body: ProductBody) {
    return this.operations.updateBarcode(token, id, body, idempotencyKey, correlationId);
  }

  @Get('barcodes/:code')
  barcode(@Headers('authorization') token: string | undefined, @Param('code') code: string) {
    return this.operations.getBarcode(token, code);
  }
}
