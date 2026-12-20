import type { Routes } from "@angular/router";
import { InboxPage } from "./pages/inbox.page";

export const inboxRoutes = [
  { path: "", component: InboxPage },
] satisfies Routes;

export default [
  {
    path: ":repositoryId/:id",
    loadComponent: () => import("./pages/review.page"),
  },
] satisfies Routes;
