import { BasePage } from './pages';
import { appRoutes } from './routes';

export const routes = appRoutes(false, { component: BasePage });
