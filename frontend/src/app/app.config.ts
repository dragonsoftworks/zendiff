import { provideHttpClient, withInterceptors } from "@angular/common/http";
import type { ApplicationConfig } from "@angular/core";
import { provideBrowserGlobalErrorListeners } from "@angular/core";
import { provideRouter, withComponentInputBinding } from "@angular/router";
import { provideApi } from "./api";
import { routes } from "./app.routes";
import { launchTokenInterceptor } from "./core/auth/launch-token.interceptor";
import { errorInterceptor } from "./core/error.interceptor";

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(
      withInterceptors([launchTokenInterceptor, errorInterceptor]),
    ),
    // Same origin: the backend serves the SPA, so the generated client uses relative paths.
    provideApi(""),
  ],
};
