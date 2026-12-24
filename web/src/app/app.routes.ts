import { Routes, Router } from '@angular/router';
import { inject } from '@angular/core';
import { Home } from './home';
import { user } from './common';

const auth = () => (user() ? true : inject(Router).parseUrl('/login'));
export const routes: Routes = [
  { path: '', component: Home },
  { path: 'login', component: Home },
  ...['boards', 'templates'].map((path) => ({
    path,
    canActivate: [auth],
    loadComponent: () => import('./library').then((m) => m.Library),
  })),
  {
    path: 'setup/:id',
    canActivate: [auth],
    loadComponent: () => import('./setup').then((m) => m.Setup),
  },
  {
    path: 'tv',
    data: { role: 'live' },
    loadComponent: () => import('./room').then((m) => m.Room),
  },
  { path: 'check', loadComponent: () => import('./device-check').then((m) => m.DeviceCheck) },
  {
    path: 'edit/:id',
    canDeactivate: [(page: import('./editor').Editor) => page.canLeave()],
    canActivate: [auth],
    loadComponent: () => import('./editor').then((m) => m.Editor),
  },
  ...['host', 'live', 'play'].map((role) => ({
    path: role + '/:code',
    data: { role },
    canActivate: role === 'host' ? [auth] : [],
    loadComponent: () => import('./room').then((m) => m.Room),
  })),
  { path: '**', redirectTo: '' },
];
