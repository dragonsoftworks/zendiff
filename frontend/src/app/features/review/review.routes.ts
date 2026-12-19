import type { Routes } from "@angular/router";
import { DiffDemoPage } from "./pages/diff-demo.page";
import { InboxPage } from "./pages/inbox.page";

export default [
  { path: "", component: InboxPage },
  { path: "diff-demo", component: DiffDemoPage },
] satisfies Routes;
