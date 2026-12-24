import { Injectable, computed, inject } from "@angular/core";
import { firstValueFrom } from "rxjs";
import type {
  ConnectionCreateRequest,
  ConnectionResponse,
  ConnectionUpdateRequest,
  ProjectListRequest,
  ProjectResponse,
  ProviderGuide,
  ProviderResponse,
} from "../../../api";
import {
  ConnectionsService,
  CredentialKind,
  MarkdownFlavor,
  ProviderKind,
} from "../../../api";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";

export { CredentialKind, MarkdownFlavor, ProviderKind };
export type {
  ConnectionCreateRequest,
  ConnectionResponse,
  ConnectionUpdateRequest,
  ProjectListRequest,
  ProjectResponse,
  ProviderGuide,
  ProviderResponse,
};
export { placeFailure } from "./connection-form.failure";
export {
  clearServerErrors,
  createConnectionForm,
  createRequest,
  defaultName,
  formatScopes,
  FormField,
  FORM_FIELDS,
  fieldMessage,
  parseServerUrl,
  patchFromConnection,
  setServerErrors,
  tokenPageUrl,
  required,
  updateRequest,
} from "./connection-form.model";
export { filterProjects, matchProject, sameServer } from "./project-picker";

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

  list(): Promise<ConnectionResponse[]> {
    return this.switcher.list();
  }

  get(id: string): Promise<ConnectionResponse> {
    return firstValueFrom(this.api.connectionsGet(id));
  }

  /** The projects the token can see; nothing is saved. A blank token with a connection id uses that connection's stored token. */
  projects(request: ProjectListRequest): Promise<ProjectResponse[]> {
    return firstValueFrom(this.api.connectionsProjects(request));
  }

  /** Tests the credential and saves; the new connection becomes the active one. */
  async create(request: ConnectionCreateRequest): Promise<ConnectionResponse> {
    const saved = await firstValueFrom(this.api.connectionsCreate(request));
    if (saved.active) return saved;
    try {
      return await this.activate(saved.id);
    } catch (error) {
      throw new ConnectionSavedError(saved, error);
    }
  }

  /** Tests the credential and saves; the edited connection becomes the active one. */
  async update(
    id: string,
    request: ConnectionUpdateRequest,
  ): Promise<ConnectionResponse> {
    const saved = await firstValueFrom(this.api.connectionsUpdate(id, request));
    return saved.active ? saved : await this.activate(saved.id);
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.api.connectionsDelete(id));
  }

  private activate(id: string): Promise<ConnectionResponse> {
    return firstValueFrom(this.api.connectionsActivate(id));
  }
}
