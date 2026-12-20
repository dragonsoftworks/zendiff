import type { Routes } from "@angular/router";
import { InboxPage } from "./pages/inbox.page";

export default [
  { path: "", component: InboxPage },
  {
    path: ":repositoryId/:id",
    loadComponent: () => import("./pages/review.page"),
  },
] satisfies Routes;
