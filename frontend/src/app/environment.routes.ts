import { appRoutes } from './routes';

export const routes = appRoutes(false, {
  loadComponent: () => import('./terminal-list').then(module => module.TerminalList),
});
