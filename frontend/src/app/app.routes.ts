import type { Routes } from "@angular/router";
import { RestartPage } from "./core/auth/restart.page";
import {
  firstRunConnectionGuard,
  noConnectionGuard,
} from "./core/auth/connections.guard";

export const routes: Routes = [
  { path: "restart", component: RestartPage },
  {
    path: "welcome",
    canMatch: [noConnectionGuard],
    loadChildren: () => import("./features/connections/welcome.routes"),
  },
  {
    path: "",
    pathMatch: "full",
    canMatch: [firstRunConnectionGuard],
    children: [{ path: "", pathMatch: "full", redirectTo: "/inbox" }],
  },
  {
    path: "review",
    pathMatch: "full",
    canMatch: [firstRunConnectionGuard],
    children: [{ path: "", pathMatch: "full", redirectTo: "/inbox" }],
  },
  {
    path: "inbox",
    canMatch: [firstRunConnectionGuard],
    loadChildren: () =>
      import("./features/review/review.routes").then((m) => m.inboxRoutes),
  },
  {
    path: "review",
    canMatch: [firstRunConnectionGuard],
    loadChildren: () => import("./features/review/review.routes"),
  },
  {
    path: "",
    canMatch: [firstRunConnectionGuard],
    loadChildren: () => import("./features/connections/connections.routes"),
  },
  { path: "**", redirectTo: "" },
];
