import { appRoutes } from './routes';

export const routes = appRoutes(true, {
  loadComponent: () => import('./fixture-page').then(module => module.FixturePage),
});
