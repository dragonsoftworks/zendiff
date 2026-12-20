import { inject } from "@angular/core";
import type { CanMatchFn } from "@angular/router";
import { Router } from "@angular/router";
import { firstValueFrom } from "rxjs";
import { ConnectionsService } from "../../api";

/** How many connections are saved; undefined when the call fails, so the page shows its own error. */
async function connectionCount(): Promise<number | undefined> {
  try {
    return (await firstValueFrom(inject(ConnectionsService).connectionsList()))
      .length;
  } catch {
    return undefined;
  }
}

/** First-run guard: every screen but Welcome opens Welcome while there is no connection. */
export const firstRunConnectionGuard: CanMatchFn = async () => {
  const router = inject(Router);
  return (await connectionCount()) === 0
    ? router.createUrlTree(["/welcome"])
    : true;
};

/** Welcome never shows once a connection exists. */
export const noConnectionGuard: CanMatchFn = async () => {
  const router = inject(Router);
  const count = await connectionCount();
  return count === undefined || count === 0
    ? true
    : router.createUrlTree(["/review"]);
};
