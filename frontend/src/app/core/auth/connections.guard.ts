import { inject } from "@angular/core";
import type { CanMatchFn, UrlSegment } from "@angular/router";
import { Router } from "@angular/router";
import { ConnectionSwitcher } from "../connections/connection-switcher";

function isNewConnection(segments: UrlSegment[]): boolean {
  return (
    segments.length === 2 &&
    segments[0]?.path === "connections" &&
    segments[1]?.path === "new"
  );
}

/** How many connections are saved; undefined when the call fails, so the page shows its own error. Shares the switcher's one list request. */
async function connectionCount(): Promise<number | undefined> {
  try {
    return (await inject(ConnectionSwitcher).list()).length;
  } catch (error) {
    console.warn("Connection check failed", error);
    return undefined;
  }
}

/** First-run guard: every screen but Welcome and Add connection opens Welcome while there is no connection. */
export const firstRunConnectionGuard: CanMatchFn = async (_route, segments) => {
  if (isNewConnection(segments)) {
    return true;
  }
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
    : router.createUrlTree(["/inbox"]);
};
