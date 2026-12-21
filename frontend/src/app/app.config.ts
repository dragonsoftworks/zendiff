import { provideHttpClient, withInterceptors } from "@angular/common/http";
import type { ApplicationConfig } from "@angular/core";
import { provideBrowserGlobalErrorListeners } from "@angular/core";
import {
  PreloadAllModules,
  provideRouter,
  withComponentInputBinding,
  withPreloading,
} from "@angular/router";
import { provideApi } from "./api";
import { routes } from "./app.routes";
import { launchTokenInterceptor } from "./core/auth/launch-token.interceptor";
import { errorInterceptor } from "./core/error.interceptor";
import { provideClientErrorHandler } from "./core/errors/client-error.handler";

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideClientErrorHandler(),
    // The review chunk loads while the inbox is idle: the first PR opens about 100 ms sooner.
    provideRouter(
      routes,
      withComponentInputBinding(),
      withPreloading(PreloadAllModules),
    ),
    provideHttpClient(
      withInterceptors([launchTokenInterceptor, errorInterceptor]),
    ),
    // Same origin: the backend serves the SPA, so the generated client uses relative paths.
    provideApi(""),
  ],
};
