import type { Routes } from "@angular/router";
import { noConnectionGuard } from "../../core/auth/connections.guard";
import { ConnectionFormPage } from "./pages/connection-form.page";
import { ConnectionsPage } from "./pages/connections.page";
import { WelcomePage } from "./pages/welcome.page";

export default [
  { path: "welcome", component: WelcomePage, canActivate: [noConnectionGuard] },
  { path: "connections", component: ConnectionsPage },
  { path: "connections/new", component: ConnectionFormPage },
  { path: "connections/:id", component: ConnectionFormPage },
] satisfies Routes;
