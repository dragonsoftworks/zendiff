import { Injectable, computed, inject } from "@angular/core";
import { rxResource } from "@angular/core/rxjs-interop";
import { firstValueFrom } from "rxjs";
import { ConnectionsService } from "../../api";

/** One connection as the top bar menu shows it. */
export interface SwitcherItem {
  id: string;
  name: string;
  active: boolean;
}

/** The top bar's connection menu: the saved connections, which one is active, and switching. */
@Injectable({ providedIn: "root" })
export class ConnectionSwitcher {
  private readonly client = inject(ConnectionsService);
  private readonly list = rxResource({
    stream: () => this.client.connectionsList(),
  });

  readonly items = computed<SwitcherItem[]>(() =>
    this.list.hasValue()
      ? this.list.value().map(({ id, name, active }) => ({ id, name, active }))
      : [],
  );
  readonly activeName = computed(
    () => this.items().find((item) => item.active)?.name ?? "",
  );
  /** Id of the active connection, or undefined while the list has not loaded (or none is active). */
  readonly activeId = computed(() =>
    this.list.hasValue()
      ? this.list.value().find((connection) => connection.active)?.id
      : undefined,
  );

  /** Makes a connection active, then reloads the menu; pages react to `activeId`. */
  async activate(id: string): Promise<void> {
    await firstValueFrom(this.client.connectionsActivate(id));
    this.list.reload();
  }

  /** Reads the connections again, after one was added, edited or removed. */
  reload(): void {
    this.list.reload();
  }
}
