import type { Routes } from "@angular/router";
import { RestartPage } from "./core/auth/restart.page";
import { homeGuard } from "./core/auth/connections.guard";
import { firstRunGuard } from "./core/auth/first-run.guard";

export const routes: Routes = [
  { path: "restart", component: RestartPage },
  {
    path: "settings",
    loadChildren: () => import("./features/settings/settings.routes"),
  },
  {
    path: "",
    canMatch: [firstRunGuard],
    loadChildren: () => import("./features/connections/connections.routes"),
  },
  {
    path: "review",
    canMatch: [firstRunGuard],
    loadChildren: () => import("./features/review/review.routes"),
  },
  // Settings doubles as home until the inbox reads real pull requests (M2); then point "" at review.
  {
    path: "",
    canMatch: [firstRunGuard, homeGuard],
    loadChildren: () => import("./features/settings/settings.routes"),
  },
  { path: "**", redirectTo: "" },
];
