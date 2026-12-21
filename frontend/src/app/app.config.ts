import { provideHttpClient, withInterceptors } from "@angular/common/http";
import type { ApplicationConfig } from "@angular/core";
import { provideBrowserGlobalErrorListeners } from "@angular/core";
import {
  MAT_TOOLTIP_DEFAULT_OPTIONS,
  type MatTooltipDefaultOptions,
} from "@angular/material/tooltip";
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
import {
  APP_VERSION,
  provideClientErrorHandler,
} from "./core/errors/client-error.handler";

declare const APP_BUILD_VERSION: string;

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideClientErrorHandler(),
    {
      provide: APP_VERSION,
      useValue:
        typeof APP_BUILD_VERSION === "string" ? APP_BUILD_VERSION : "dev",
    },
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
    {
      provide: MAT_TOOLTIP_DEFAULT_OPTIONS,
      useValue: {
        position: "below",
        showDelay: 0,
        hideDelay: 0,
        touchendHideDelay: 1500,
        disableTooltipInteractivity: true,
      } satisfies MatTooltipDefaultOptions,
    },
  ],
};
