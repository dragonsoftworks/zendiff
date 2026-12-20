import type { Routes } from "@angular/router";
import { ConnectionFormPage } from "./pages/connection-form.page";
import { ConnectionsPage } from "./pages/connections.page";

export default [
  { path: "connections", component: ConnectionsPage },
  { path: "connections/new", component: ConnectionFormPage },
  { path: "connections/:id", component: ConnectionFormPage },
] satisfies Routes;
