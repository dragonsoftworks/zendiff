import { inject } from "@angular/core";
import type { CanMatchFn } from "@angular/router";
import { Router } from "@angular/router";
import { firstValueFrom } from "rxjs";
import { SettingsService } from "../../api";

/** Sends the user to Settings until every required setting is set and works. */
export const firstRunGuard: CanMatchFn = async () => {
  const router = inject(Router);
  try {
    const status = await firstValueFrom(
      inject(SettingsService).settingsStatus(),
    );
    return status.complete || router.createUrlTree(["/settings"]);
  } catch {
    // A failed status call means "settings" too: the page shows the error.
    return router.createUrlTree(["/settings"]);
  }
};
