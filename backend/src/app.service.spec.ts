import { AppService } from './app.service';

describe('AppService', () => {
  it('returns a healthy service status without breaking existing consumers', () => {
    expect(new AppService().health()).toEqual({ status: 'ok', service: 'jeito-gostoso-api' });
  });
});
