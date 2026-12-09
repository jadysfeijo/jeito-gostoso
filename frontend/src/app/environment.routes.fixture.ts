import { appRoutes } from './routes';

export const routes = appRoutes(true, {
  loadComponent: () => import('./terminal-list').then(module => module.TerminalList),
});
