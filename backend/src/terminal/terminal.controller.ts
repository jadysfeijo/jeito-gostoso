import { Body, Controller, Get, Header, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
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

  @Get('employees')
  @Header('Cache-Control', 'no-store')
  employees(@Headers('authorization') bearer?: string, @Query('purpose') purpose?: unknown) {
    return this.auth.listEmployees(bearer, purpose);
  }

  @Get('catalog/products/:productId/presentations')
  @Header('Cache-Control', 'no-store')
  catalogPresentations(@Headers('authorization') bearer: string | undefined, @Param('productId') productId: string) {
    return this.auth.catalogPresentations(bearer, productId);
  }

  @Get('catalog/presentations')
  @Header('Cache-Control', 'no-store')
  catalogPresentationsByQuery(@Headers('authorization') bearer: string | undefined, @Query('productId') productId: string) {
    return this.auth.catalogPresentations(bearer, productId);
  }

  @Get('catalog/lookup')
  @Header('Cache-Control', 'no-store')
  catalogLookup(@Headers('authorization') bearer: string | undefined, @Query('code') code: unknown) {
    return this.auth.catalogLookup(bearer, code);
  }

  @Get('catalog/search')
  @Header('Cache-Control', 'no-store')
  catalogSearch(@Headers('authorization') bearer: string | undefined, @Query('q') query: unknown) {
    return this.auth.catalogSearch(bearer, query);
  }

  @Get('stock/destinations')
  @Header('Cache-Control', 'no-store')
  stockDestinations(@Headers('authorization') bearer?: string) { return this.auth.listStockDestinations(bearer); }

  @Get('stock/products/:productId')
  @Header('Cache-Control', 'no-store')
  stockProduct(@Headers('authorization') bearer: string | undefined, @Param('productId') productId: string) {
    return this.auth.stockProduct(bearer, productId);
  }

  @Get('stock/locations/:locationId')
  @Header('Cache-Control', 'no-store')
  stockLocation(@Headers('authorization') bearer: string | undefined, @Param('locationId') locationId: string, @Query('q') query?: unknown) {
    return this.auth.stockLocation(bearer, locationId, query);
  }

  @Get('stock/packages/:code')
  @Header('Cache-Control', 'no-store')
  stockPackage(@Headers('authorization') bearer: string | undefined, @Param('code') code: string) {
    return this.auth.stockPackage(bearer, code);
  }
}
