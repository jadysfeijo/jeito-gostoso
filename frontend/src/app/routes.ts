import { Route, Routes } from '@angular/router';
import { BasePage } from './pages';
import { requireAdmin } from './admin-auth';
import { AuthPage } from './auth-page';
import { Shell } from './shell';
import { terminalDetailCanDeactivate } from './terminal-detail';
import { TerminalPage } from './terminal-page';

export function appRoutes(fixture: boolean, adminPage: Pick<Route, 'component' | 'loadComponent'>): Routes {
  return [
    { path: '', pathMatch: 'full', redirectTo: 'login' },
    { path: 'login', component: fixture ? BasePage : AuthPage, title: 'Entrar', data: { title: 'Entrar', standalone: true, entry: true, fixture, view: 'login' } },
    { path: 'login/recuperar', component: AuthPage, title: 'Recuperar senha', data: { view: 'forgot' } },
    { path: 'login/nova-senha', component: AuthPage, title: 'Nova senha', data: { view: 'reset' } },
    { path: 'terminal', component: TerminalPage, title: 'Terminal', data: { fixture, terminal: true } },
    {
      path: 'admin', component: Shell, canActivateChild: fixture ? [] : [requireAdmin], data: { fixture }, children: [
        { path: '', loadComponent: () => import('./dashboard').then(module => module.Dashboard), title: 'Painel', data: { fixture } },
        {
          path: 'funcionarios',
          loadComponent: () => import('./employee-list').then(module => module.EmployeeList),
          title: 'Funcionários',
          data: { fixture },
        },
        {
          path: 'funcionarios/:id',
          loadComponent: () => import('./employee-detail').then(module => module.EmployeeDetail),
          title: 'Funcionário',
          data: { title: 'Funcionário', section: 'employees', fixture },
        },
        { path: 'terminais', ...adminPage, title: 'Terminais', data: { title: 'Terminais', section: 'terminals', fixture } },
        { path: 'terminais/:id', loadComponent: () => import('./terminal-detail').then(module => module.TerminalDetail), canDeactivate: [terminalDetailCanDeactivate], title: 'Terminal', data: { title: 'Terminal', section: 'terminals', fixture } },
      ],
    },
    { path: '**', component: BasePage, title: 'Página não encontrada', data: { title: 'Página não encontrada' } },
  ];
}
