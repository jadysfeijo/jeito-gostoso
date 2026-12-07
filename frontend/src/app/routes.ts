import { Route, Routes } from '@angular/router';
import { BasePage } from './pages';
import { Shell } from './shell';

export function appRoutes(fixture: boolean, adminPage: Pick<Route, 'component' | 'loadComponent'>): Routes {
  return [
    { path: '', pathMatch: 'full', redirectTo: 'login' },
    { path: 'login', component: BasePage, title: 'Entrar', data: { title: 'Entrar', standalone: true, entry: true, fixture } },
    { path: 'login/recuperar', component: BasePage, title: 'Recuperar senha', data: { title: 'Recuperar senha', standalone: true } },
    { path: 'login/nova-senha', component: BasePage, title: 'Nova senha', data: { title: 'Nova senha', standalone: true } },
    { path: 'terminal', component: BasePage, title: 'Terminal', data: { title: 'Terminal', standalone: true, terminal: true } },
    {
      path: 'admin', component: Shell, children: [
        { path: '', ...adminPage, title: 'Painel', data: { title: 'Painel', section: 'dashboard' } },
        {
          path: 'funcionarios',
          loadComponent: () => import('./employee-list').then(module => module.EmployeeList),
          title: 'Funcionários',
          data: { fixture },
        },
        { path: 'funcionarios/:id', ...adminPage, title: 'Funcionário', data: { title: 'Funcionário', section: 'employees' } },
        { path: 'terminais', ...adminPage, title: 'Terminais', data: { title: 'Terminais', section: 'terminals' } },
        { path: 'terminais/:id', ...adminPage, title: 'Terminal', data: { title: 'Terminal', section: 'terminals' } },
      ],
    },
    { path: '**', component: BasePage, title: 'Página não encontrada', data: { title: 'Página não encontrada' } },
  ];
}
