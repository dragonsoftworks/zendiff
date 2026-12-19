import { LOCALE_ID } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { App } from "./app/app";
import { appConfig } from "./app/app.config";
import { startLocale } from "./app/core/i18n/locale";

startLocale()
  .then((locale) =>
    bootstrapApplication(App, {
      providers: [
        ...appConfig.providers,
        { provide: LOCALE_ID, useValue: locale },
      ],
    }),
  )
  .catch((err: unknown) => console.error(err));
