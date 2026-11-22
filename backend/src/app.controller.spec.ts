import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from './app.module';

describe('AppController HTTP', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.listen(0, '127.0.0.1');
  });

  afterAll(async () => {
    await app?.close();
  });

  it('returns HTTP 200 and preserves the existing health contract for GET /health', async () => {
    const response = await fetch(`${await app.getUrl()}/health`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok', service: 'jeito-gostoso-api' });
  });

  it('returns the API version as JSON', async () => {
    const response = await fetch(`${await app.getUrl()}/version`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ version: '0.1.0' });
  });
});
