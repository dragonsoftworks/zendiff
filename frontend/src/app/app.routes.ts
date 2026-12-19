import type { Routes } from "@angular/router";
import { RestartPage } from "./core/auth/restart.page";
import { firstRunGuard } from "./core/auth/first-run.guard";

export const routes: Routes = [
  { path: "restart", component: RestartPage },
  {
    path: "settings",
    loadChildren: () => import("./features/settings/settings.routes"),
  },
  // Day 0 has no main feature yet: Settings doubles as home. Point "" at the first real feature.
  {
    path: "",
    canMatch: [firstRunGuard],
    loadChildren: () => import("./features/settings/settings.routes"),
  },
  { path: "**", redirectTo: "" },
];
