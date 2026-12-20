import { Injectable, computed, inject, signal } from "@angular/core";
import { rxResource } from "@angular/core/rxjs-interop";
import { firstValueFrom } from "rxjs";
import { ConnectionsService } from "../../api";
import { AppError } from "../../shared/util/app-error";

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
  private readonly revisionState = signal(0);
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
  /** The active connection record, or undefined while the list has not loaded (or none is active). */
  readonly activeConnection = computed(() =>
    this.list.hasValue()
      ? this.list.value().find((connection) => connection.active)
      : undefined,
  );
  /** Id of the active connection, or undefined while the list has not loaded (or none is active). */
  readonly activeId = computed(() => this.activeConnection()?.id);
  /** Error from loading the connections list, if the last load failed. */
  readonly error = computed(() => {
    const error: unknown = this.list.error();
    return error === undefined ? undefined : AppError.from(error);
  });
  /** Incremented whenever `reload()` is called so pages reload even if `activeId` is unchanged. */
  readonly revision = this.revisionState.asReadonly();

  /** Makes a connection active, then reloads the menu; pages react to `activeId`. */
  async activate(id: string): Promise<void> {
    await firstValueFrom(this.client.connectionsActivate(id));
    this.list.reload();
  }

  /** Reads the connections again, after one was added, edited or removed. */
  reload(): void {
    this.revisionState.update((n) => n + 1);
    this.list.reload();
  }
}
