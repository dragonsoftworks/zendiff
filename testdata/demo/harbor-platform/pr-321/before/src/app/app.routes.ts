import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { DashboardPageComponent } from './dashboard/dashboard-page.component';
import { SettingsGeneralComponent } from './settings/settings-general.component';
import { SettingsSecurityComponent } from './settings/settings-security.component';

const routes: Routes = [
  { path: '', component: DashboardPageComponent },
  { path: 'settings', component: SettingsGeneralComponent },
  { path: 'settings/security', component: SettingsSecurityComponent },
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule],
})
export class AppRoutingModule {}
