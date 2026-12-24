import { Injectable, computed, inject, signal } from "@angular/core";
import { rxResource } from "@angular/core/rxjs-interop";
import { firstValueFrom, shareReplay, tap } from "rxjs";
import type { Observable } from "rxjs";
import { ConnectionsService } from "../../api";
import type { ConnectionResponse, ProviderKind } from "../../api";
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
  /** The one in-flight or settled list request; cleared on reload and on failure so every reader shares one call. */
  private inflight: Observable<ConnectionResponse[]> | undefined;
  private readonly listResource = rxResource({
    stream: () => this.shared(),
  });
  private readonly providersResource = rxResource({
    stream: () => this.client.connectionsProviders(),
  });

  /** Every saved connection; empty until the list has loaded. */
  readonly connections = computed<ConnectionResponse[]>(() =>
    this.listResource.hasValue() ? this.listResource.value() : [],
  );
  /** True while the connections list is loading or reloading. */
  readonly loading = this.listResource.isLoading;
  /** The provider metadata the app ships; empty until loaded. */
  readonly providers = computed(() =>
    this.providersResource.hasValue() ? this.providersResource.value() : [],
  );
  /** Error from loading the provider metadata, if the last load failed. */
  readonly providersError = computed(() => {
    const error: unknown = this.providersResource.error();
    return error === undefined ? undefined : AppError.from(error);
  });
  readonly items = computed<SwitcherItem[]>(() =>
    this.listResource.hasValue()
      ? this.listResource
          .value()
          .map(({ id, name, active }) => ({ id, name, active }))
      : [],
  );
  readonly activeName = computed(
    () => this.items().find((item) => item.active)?.name ?? "",
  );
  /** The active connection record, or undefined while the list has not loaded (or none is active). */
  readonly activeConnection = computed(() =>
    this.listResource.hasValue()
      ? this.listResource.value().find((connection) => connection.active)
      : undefined,
  );
  /** Display name of the active connection's provider from metadata, or empty when unknown. */
  readonly activeProviderName = computed(() => {
    const kind = this.activeConnection()?.providerKind;
    if (kind === undefined || !this.providersResource.hasValue()) {
      return "";
    }
    const byKind = new Map<ProviderKind, string>();
    for (const provider of this.providersResource.value()) {
      if (!byKind.has(provider.kind)) {
        byKind.set(provider.kind, provider.displayName);
      }
    }
    return byKind.get(kind) ?? "";
  });
  /** Id of the active connection, or undefined while the list has not loaded (or none is active). */
  readonly activeId = computed(() => this.activeConnection()?.id);
  /** Error from loading the connections list, if the last load failed. */
  readonly error = computed(() => {
    const error: unknown = this.listResource.error();
    return error === undefined ? undefined : AppError.from(error);
  });
  /** Incremented whenever `reload()` is called so pages reload even if `activeId` is unchanged. */
  readonly revision = this.revisionState.asReadonly();

  /** The connections as one shared request: the switcher, the facade and the route guards read the same call. */
  list(): Promise<ConnectionResponse[]> {
    return firstValueFrom(this.shared());
  }

  /** Reads the provider metadata again (the form's Retry). */
  reloadProviders(): void {
    this.providersResource.reload();
  }

  /** Makes a connection active, then reloads the menu; pages react to `activeId`. */
  async activate(id: string): Promise<void> {
    await firstValueFrom(this.client.connectionsActivate(id));
    this.inflight = undefined;
    this.listResource.reload();
  }

  /** Reads the connections again, after one was added, edited or removed. */
  reload(): void {
    this.revisionState.update((n) => n + 1);
    this.inflight = undefined;
    this.listResource.reload();
  }

  private shared(): Observable<ConnectionResponse[]> {
    this.inflight ??= this.client.connectionsList().pipe(
      tap({
        error: () => {
          this.inflight = undefined;
        },
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.inflight;
  }
}
