import { Injectable, computed, inject } from "@angular/core";
import { rxResource } from "@angular/core/rxjs-interop";
import { firstValueFrom } from "rxjs";
import type {
  ConnectionCreateRequest,
  ConnectionResponse,
  ConnectionUpdateRequest,
  ProviderResponse,
} from "../../../api";
import { ConnectionsService, CredentialKind, ProviderKind } from "../../../api";
import { AppError } from "../../../shared/util/app-error";

export { CredentialKind, ProviderKind };
export type {
  ConnectionCreateRequest,
  ConnectionResponse,
  ConnectionUpdateRequest,
  ProviderResponse,
};

/** One saved connection as the manage page lists it. */
export interface ConnectionRow {
  id: string;
  name: string;
  /** `server URL · project`. */
  detail: string;
}

/** Connections for the UI: the providers the app ships and the saved connections, read and changed through the generated client. */
@Injectable({ providedIn: "root" })
export class ConnectionsFacade {
  private readonly api = inject(ConnectionsService);
  private readonly listResource = rxResource({
    stream: () => this.api.connectionsList(),
  });
  private readonly providersResource = rxResource({
    stream: () => this.api.connectionsProviders(),
  });

  readonly providers = computed(() =>
    this.providersResource.hasValue() ? this.providersResource.value() : [],
  );
  readonly listError = computed(() => {
    const error: unknown = this.listResource.error();
    return error === undefined ? undefined : AppError.from(error);
  });
  readonly providersError = computed(() => {
    const error: unknown = this.providersResource.error();
    return error === undefined ? undefined : AppError.from(error);
  });

  readonly loading = this.listResource.isLoading;
  /** Saved connections as the manage page lists them. */
  readonly rows = computed<ConnectionRow[]>(() =>
    this.listResource.hasValue()
      ? this.listResource.value().map((c) => ({
          id: c.id,
          name: c.name,
          detail: `${c.serverUrl} · ${c.project}`,
        }))
      : [],
  );

  reload(): void {
    this.listResource.reload();
  }

  list(): Promise<ConnectionResponse[]> {
    return firstValueFrom(this.api.connectionsList());
  }

  get(id: string): Promise<ConnectionResponse> {
    return firstValueFrom(this.api.connectionsGet(id));
  }

  /** Tests the credential and saves; the new connection becomes the active one. */
  async create(request: ConnectionCreateRequest): Promise<ConnectionResponse> {
    const saved = await firstValueFrom(this.api.connectionsCreate(request));
    return this.changed(saved.active ? saved : await this.activate(saved.id));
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
    this.listResource.reload();
    return result;
  }

  private activate(id: string): Promise<ConnectionResponse> {
    return firstValueFrom(this.api.connectionsActivate(id));
  }
}
