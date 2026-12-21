import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./dashboard/dashboard-page.component').then((m) => m.DashboardPageComponent) },
  { path: 'settings', loadComponent: () => import('./settings/settings-general.component').then((m) => m.SettingsGeneralComponent) },
  { path: 'settings/security', loadComponent: () => import('./settings/settings-security.component').then((m) => m.SettingsSecurityComponent) },
];
