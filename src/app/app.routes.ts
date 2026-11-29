import { Routes } from '@angular/router';
import { Layout } from './shared/presentation/components/layout/layout';
import { authGuard } from './modules/iam/presentation/guards/auth.guard';
import { userGuard } from './modules/iam/presentation/guards/user.guard';
import { IAM_ACCOUNT_ROUTES, IAM_ROUTES } from './modules/iam/presentation/iam.routes';
import { principalGuard } from './modules/iam/presentation/guards/principal.guard';
import { HOME_ROUTES } from './modules/home/presentation/home.routes';

/*
  SmartGN has no landing page: the app boots into the authenticated shell.
  Public IAM pages (sign-in, password recovery, activation) sit at the root;
  every other feature is lazily mounted inside the shared Layout.
*/
export const routes: Routes = [
  ...IAM_ROUTES,

  {
    path: '',
    component: Layout,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./modules/iam/presentation/views/role-redirect/role-redirect').then(
            (m) => m.RoleRedirect,
          ),
      },
      {
        path: 'monitoring',
        canActivate: [userGuard],
        loadComponent: () => import('./modules/analytics/presentation/monitoring').then((m) => m.MonitoringPage),
      },
      {
        path: 'alerts',
        loadComponent: () => import('./modules/analytics/presentation/alerts').then((m) => m.AlertsPage),
      },
      ...HOME_ROUTES,
      {
        path: 'installation',
        loadChildren: () =>
          import('./modules/installation/presentation/installation.routes').then(
            (m) => m.INSTALLATION_ROUTES,
          ),
      },
      {
        path: 'support',
        loadChildren: () =>
          import('./modules/support/presentation/support.routes').then(
            (m) => m.SUPPORT_ROUTES,
          ),
      },
      {
        path: 'payments',
        canActivate: [principalGuard],
        loadChildren: () =>
          import('./modules/payment/presentation/payment.routes').then(
            (m) => m.PAYMENT_ROUTES,
          ),
      },
      {
        path: 'account',
        children: IAM_ACCOUNT_ROUTES,
      },
    ],
  },

  { path: '**', redirectTo: '/home' },
];
