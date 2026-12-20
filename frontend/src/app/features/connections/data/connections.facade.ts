import { Injectable, computed, inject } from "@angular/core";
import { firstValueFrom } from "rxjs";
import type {
  ConnectionCreateRequest,
  ConnectionResponse,
  ConnectionUpdateRequest,
  ProviderGuide,
  ProviderResponse,
} from "../../../api";
import { ConnectionsService, CredentialKind, ProviderKind } from "../../../api";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";

export { CredentialKind, ProviderKind };
export type {
  ConnectionCreateRequest,
  ConnectionResponse,
  ConnectionUpdateRequest,
  ProviderGuide,
  ProviderResponse,
};

/** One saved connection as the manage page lists it. */
export interface ConnectionRow {
  id: string;
  name: string;
  /** `server URL · project`. */
  detail: string;
  active: boolean;
}

/** A create that was saved but could not be made active: the connection exists, so a retry must update it, not create another. */
export class ConnectionSavedError extends Error {
  readonly connection: ConnectionResponse;
  readonly reason: unknown;

  constructor(connection: ConnectionResponse, reason: unknown) {
    super("The connection was saved but not activated");
    this.connection = connection;
    this.reason = reason;
  }
}

/** Connections for the UI: the providers the app ships and the saved connections, read and changed through the generated client. */
@Injectable({ providedIn: "root" })
export class ConnectionsFacade {
  private readonly api = inject(ConnectionsService);
  private readonly switcher = inject(ConnectionSwitcher);

  readonly providers = this.switcher.providers;
  readonly listError = this.switcher.error;
  readonly providersError = this.switcher.providersError;

  readonly loading = this.switcher.loading;
  /** Saved connections as the manage page lists them. */
  readonly rows = computed<ConnectionRow[]>(() =>
    this.switcher.connections().map((c) => ({
      id: c.id,
      name: c.name,
      detail: `${c.serverUrl} · ${c.project}`,
      active: c.active,
    })),
  );

  /** Reads the connections and the provider metadata again (Retry). */
  reload(): void {
    this.switcher.reload();
    this.switcher.reloadProviders();
  }

  /** Reads the provider metadata again, after its load failed. */
  reloadProviders(): void {
    this.switcher.reloadProviders();
  }

  list(): Promise<ConnectionResponse[]> {
    return this.switcher.list();
  }

  get(id: string): Promise<ConnectionResponse> {
    return firstValueFrom(this.api.connectionsGet(id));
  }

  /** Tests the credential and saves; the new connection becomes the active one. */
  async create(request: ConnectionCreateRequest): Promise<ConnectionResponse> {
    const saved = await firstValueFrom(this.api.connectionsCreate(request));
    if (saved.active) return this.changed(saved);
    try {
      return this.changed(await this.activate(saved.id));
    } catch (error) {
      this.switcher.reload();
      throw new ConnectionSavedError(saved, error);
    }
  }

  /** Tests the credential and saves; the edited connection becomes the active one. */
  async update(
    id: string,
    request: ConnectionUpdateRequest,
  ): Promise<ConnectionResponse> {
    const saved = await firstValueFrom(this.api.connectionsUpdate(id, request));
    return this.changed(saved.active ? saved : await this.activate(saved.id));
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.api.connectionsDelete(id));
    this.changed(undefined);
  }

  /** Re-reads the list the manage page shows after a write. */
  private changed<T>(result: T): T {
    this.switcher.reload();
    return result;
  }

  private activate(id: string): Promise<ConnectionResponse> {
    return firstValueFrom(this.api.connectionsActivate(id));
  }
}
