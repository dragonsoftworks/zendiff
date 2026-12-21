import type { Router } from "@angular/router";
import type { ConnectionSwitcher } from "./connection-switcher";

/** Makes the connection active when it is not yet, then opens its inbox; errors reach the caller. */
export async function openConnectionInbox(
  switcher: Pick<ConnectionSwitcher, "activate">,
  router: Router,
  connection: { id: string; active: boolean },
): Promise<void> {
  if (!connection.active) {
    await switcher.activate(connection.id);
  }
  await router.navigate(["/inbox"]);
}
