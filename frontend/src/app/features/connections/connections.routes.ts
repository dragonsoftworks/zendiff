import type { Routes } from "@angular/router";
import { ConnectionFormPage } from "./pages/connection-form.page";
import { WelcomePage } from "./pages/welcome.page";

export default [
  { path: "welcome", component: WelcomePage },
  { path: "connections/new", component: ConnectionFormPage },
] satisfies Routes;
