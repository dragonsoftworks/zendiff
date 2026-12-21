import type { Routes } from "@angular/router";
import { unsavedChangesGuard } from "../../core/forms/unsaved-changes";
import { ConnectionFormPage } from "./pages/connection-form.page";
import { ConnectionsPage } from "./pages/connections.page";

export default [
  { path: "connections", component: ConnectionsPage },
  {
    path: "connections/new",
    component: ConnectionFormPage,
    canDeactivate: [unsavedChangesGuard],
  },
  {
    path: "connections/:id",
    component: ConnectionFormPage,
    canDeactivate: [unsavedChangesGuard],
  },
] satisfies Routes;
