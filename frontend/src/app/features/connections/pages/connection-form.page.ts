import { UnsavedChanges } from "../../../core/forms/unsaved-changes";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { inOverlay } from "../../../shared/util/overlay";
import { Location } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ErrorHandler,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ReactiveFormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { FooterStatus } from "../../../core/shell/footer-status";
import { TopBar } from "../../../core/shell/top-bar";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { DswConfirm } from "../../../shared/dsw/dialog/dialog";
import { ButtonDirective } from "../../../shared/dsw/button/button";
import { DSW_FORM } from "../../../shared/dsw/form/form";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
import { LinkDirective } from "../../../shared/dsw/link/link";
import { DSW_PAGE } from "../../../shared/dsw/page/page.component";
import {
  DSW_FORM_FIELD,
  type FormFieldComponent,
} from "../../../shared/dsw/form-field/form-field.component";
import type { DswFieldOption } from "../../../shared/dsw/form-field/form-field.component";
import { AppError } from "../../../shared/util/app-error";
import { errorText } from "../../../shared/util/error-text";
import type {
  ConnectionResponse,
  ProjectListRequest,
  ProjectResponse,
} from "../data/connections.facade";
import {
  clearServerErrors,
  ConnectionSavedError,
  ConnectionsFacade,
  createConnectionForm,
  createRequest,
  CredentialKind,
  filterProjects,
  FormField,
  fieldMessage,
  matchProject,
  parseServerUrl,
  patchFromConnection,
  placeFailure,
  required,
  sameServer,
  setServerErrors,
  updateRequest,
} from "../data/connections.facade";
import { focusField, focusFirstError } from "./connection-form.focus";
import { providerHints } from "./connection-form.hints";
import { DSW_ICON } from "../../../shared/dsw/icon/icon.component";

/** How long the server URL and token sit still before the projects are listed. */
const PROJECT_LIST_DEBOUNCE_MS = 500;

/** Add (`connections/new`) or edit (`connections/:id`) a connection; Test and save checks the credential before saving. */

@Component({
  selector: "app-connection-form-page",
  imports: [
    LinkDirective,
    ButtonDirective,
    ...DSW_FORM,
    ...DSW_FORM_FIELD,
    ...DSW_ICON,
    ...DSW_LAYOUT,
    ...DSW_PAGE,
    ErrorMessageComponent,
    ReactiveFormsModule,
  ],
  host: { "(document:keydown.escape)": "onEscape($event)" },
  templateUrl: "./connection-form.page.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionFormPage {
  /** Route param of `connections/:id`; absent on `connections/new`. */
  readonly id = input<string>();
  /** Query param `focus=token` (the inbox's Reconnect) opens the page with the token field focused. */
  readonly focus = input<string>();

  private readonly facade = inject(ConnectionsFacade);
  private readonly switcher = inject(ConnectionSwitcher);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly confirm = inject(DswConfirm);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly topBar = inject(TopBar);
  private readonly errors = inject(ErrorHandler);
  private readonly report = (error: unknown) => this.errors.handleError(error);

  protected readonly Field = FormField;
  protected readonly providerFieldId = "cf-provider";
  protected readonly urlFieldId = "cf-url";
  protected readonly projectFieldId = "cf-project";
  protected readonly tokenFieldId = "cf-token";
  protected readonly nameFieldId = "cf-name";
  protected readonly providers = this.facade.providers;
  protected readonly providersError = this.facade.providersError;
  private readonly saved = signal<ConnectionResponse | undefined>(undefined);
  /** Editing a saved connection: from the route, or after a create that saved but did not activate. */
  protected readonly isEdit = computed(
    () => this.id() !== undefined || this.saved() !== undefined,
  );
  protected readonly title = computed(() =>
    this.isEdit()
      ? $localize`:@@connections.form.title.edit:Edit connection`
      : $localize`:@@connections.form.title.add:Add connection`,
  );
  protected readonly testing = signal(false);
  protected readonly showToken = signal(false);
  protected readonly bannerError = signal<AppError | undefined>(undefined);
  private loadRequest = 0;
  /** False while editing a connection that has not loaded (or failed to load): saving and deleting wait for it. */
  protected readonly ready = computed(
    () => !this.isEdit() || this.saved() !== undefined,
  );

  protected readonly form = createConnectionForm();

  private readonly values = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });
  /** The selected provider from backend metadata. */
  protected readonly selectedProvider = computed(() => {
    const kind = this.values().providerKind;
    return this.providers().find((p) => p.kind === kind);
  });
  protected readonly guide = computed(() => this.selectedProvider()?.guide);
  protected readonly providerOptions = computed<DswFieldOption[]>(() =>
    this.providers().map((provider) => ({
      value: provider.kind,
      label: provider.displayName,
    })),
  );
  /** The token field shows when the chosen provider authenticates with a personal access token. */
  protected readonly usesToken = computed(
    () =>
      this.selectedProvider()?.capabilities.credentialKinds.includes(
        CredentialKind.PERSONAL_ACCESS_TOKEN,
      ) ?? false,
  );
  private readonly hints = providerHints(this.values, this.guide);
  protected readonly urlPlaceholder = this.hints.urlPlaceholder;
  protected readonly urlHint = this.hints.urlHint;
  protected readonly tokenScopesHint = this.hints.tokenScopesHint;
  protected readonly tokenUrl = this.hints.tokenUrl;
  protected readonly namePlaceholder = this.hints.namePlaceholder;
  protected readonly revealLabel = computed(() =>
    this.showToken()
      ? $localize`:@@connections.form.token.hide:Hide token`
      : $localize`:@@connections.form.token.show:Show token`,
  );
  protected readonly scopeLink = signal(false);
  protected readonly scopeErrorUrl = signal<string | undefined>(undefined);

  /** The projects the token can see; empty until listed, and after a failed listing. */
  protected readonly projects = signal<ProjectResponse[]>([]);
  /** Why the project list failed; the hint shows it next to the type-the-name fallback. */
  protected readonly projectsError = signal<AppError | undefined>(undefined);
  protected readonly projectsFailureReason = computed(() => {
    const e = this.projectsError();
    return e === undefined
      ? ""
      : errorText(e.code, e.message, e.requiredScopes);
  });
  protected readonly projectOptions = computed(() =>
    filterProjects(this.projects(), this.values().project ?? ""),
  );
  protected readonly projectFieldOptions = computed<DswFieldOption[]>(() =>
    this.projectOptions().map((project) => ({
      value: project.name,
      label: project.name,
    })),
  );
  /** The listed project the field text names, if any. */
  protected readonly projectMatch = computed(() =>
    matchProject(this.projects(), this.values().project ?? ""),
  );
  protected readonly createTokenLabel = $localize`:@@error.createToken:Create token`;
  protected readonly projectFoundLabel = $localize`:@@connections.form.project.found:Project found`;
  protected readonly projectsFailedHint = $localize`:@@connections.form.project.failed:Couldn't list projects; type the name.`;
  protected readonly projectsLoading = signal(false);
  protected readonly projectsToggleLabel = $localize`:@@connections.form.project.toggle:Show projects`;
  private projectsRequest = 0;
  private listedFor: string | undefined;

  constructor() {
    const hints = inject(ShortcutHints);
    const status = inject(FooterStatus);
    hints.setHints(
      $localize`:@@connections.form.hints:Enter Save · Esc Cancel`,
    );
    status.setSource(
      signal(
        $localize`:@@connections.form.status:The token is stored only in the system keychain.`,
      ),
    );
    const destroyRef = inject(DestroyRef);
    inject(UnsavedChanges).track(() => this.form.dirty, destroyRef);
    destroyRef.onDestroy(() => {
      hints.setHints(undefined);
      status.setSource(undefined);
      this.topBar.setBare(false);
    });
    effect(() => {
      const first = this.providers()[0];
      if (first && this.form.controls.providerKind.value === null)
        this.form.controls.providerKind.setValue(first.kind);
    });
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id).catch(this.report));
    });
    effect(() => {
      const needed = this.id() === undefined && this.usesToken();
      untracked(() => {
        this.form.controls.token.setValidators(needed ? required : []);
        this.form.controls.token.updateValueAndValidity();
      });
    });
    let initialFocusDone = false;
    let pendingTokenFocus = false;
    afterRenderEffect(() => {
      const wantToken = this.focus() === "token";
      const usesToken = this.usesToken();
      if (!initialFocusDone) {
        initialFocusDone = true;
        if (wantToken) {
          pendingTokenFocus = !untracked(() =>
            this.focusField(FormField.Token),
          );
        } else {
          untracked(() => this.focusField(FormField.Provider));
        }
        return;
      }
      if (
        pendingTokenFocus &&
        usesToken &&
        untracked(() => this.focusField(FormField.Token))
      ) {
        pendingTokenFocus = false;
      }
    });
  }

  /**
   * What to ask the backend once the server and token are filled in: the typed token, or in edit
   * mode with the token left blank the saved connection's, while the server is unchanged.
   */
  protected readonly listing = computed<ProjectListRequest | undefined>(() => {
    const { providerKind, serverUrl = "", token = "" } = this.values();
    if (!providerKind || !this.usesToken()) return undefined;
    if (!parseServerUrl(serverUrl)) return undefined;
    const typed = token.trim();
    if (typed !== "")
      return { providerKind, serverUrl: serverUrl.trim(), token: typed };
    const connection = this.saved();
    if (
      connection === undefined ||
      !connection.secretSet ||
      connection.providerKind.localeCompare(providerKind) !== 0 ||
      !sameServer(connection.serverUrl, serverUrl)
    )
      return undefined;
    return {
      providerKind,
      serverUrl: serverUrl.trim(),
      connectionId: connection.id,
    };
  });

  /** Lists the projects a debounce after the request settles; a newer request cancels the wait. */
  private readonly listProjectsOnChange = effect((onCleanup) => {
    const request = this.listing();
    if (request === undefined) return;
    const timer = setTimeout(
      () => void this.listProjects(request).catch(this.report),
      PROJECT_LIST_DEBOUNCE_MS,
    );
    onCleanup(() => clearTimeout(timer));
  });

  /** Opens the list on focus when there is something to pick and nothing typed yet. */
  protected openProjectsIfBlank(field: FormFieldComponent): void {
    if (
      this.projects().length > 0 &&
      (this.values().project ?? "").trim() === ""
    )
      field.openPanel();
  }

  /** Writes the listed project's exact name over a differently-cased match. */
  protected normalizeProject(): void {
    const match = this.projectMatch();
    const control = this.form.controls.project;
    if (match && control.value !== match.name) control.setValue(match.name);
  }

  private readonly formEvents = toSignal(this.form.events, {
    initialValue: undefined,
  });
  protected readonly messages = computed(() => {
    this.values();
    this.formEvents();
    return {
      provider: fieldMessage(
        FormField.Provider,
        this.form.controls.providerKind.errors,
      ),
      serverUrl: fieldMessage(
        FormField.ServerUrl,
        this.form.controls.serverUrl.errors,
      ),
      project: fieldMessage(
        FormField.Project,
        this.form.controls.project.errors,
      ),
      token: fieldMessage(FormField.Token, this.form.controls.token.errors),
      name: fieldMessage(FormField.Name, this.form.controls.name.errors),
    };
  });

  protected async submit(): Promise<void> {
    if (this.testing() || !this.ready()) return;
    this.bannerError.set(undefined);
    this.scopeLink.set(false);
    this.scopeErrorUrl.set(undefined);
    clearServerErrors(this.form);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.touchFields();
      this.focusFirstError();
      return;
    }
    this.testing.set(true);
    try {
      await this.save();
      this.switcher.reload();
      this.form.markAsPristine();
      await this.router.navigate(["/inbox"]);
    } catch (error) {
      if (error instanceof ConnectionSavedError) {
        this.switcher.reload();
        // Saved but not activated: edit it from now on, so a retry cannot create a duplicate.
        this.saved.set(error.connection);
        this.fail(AppError.from(error.reason));
      } else {
        this.fail(AppError.from(error));
      }
    } finally {
      this.testing.set(false);
    }
  }

  protected retryProviders(): void {
    this.switcher.reloadProviders();
  }

  protected cancel(): void {
    const state: unknown = this.location.getState();
    const id =
      typeof state === "object" && state !== null && "navigationId" in state
        ? state.navigationId
        : 0;
    if (typeof id === "number" && id > 1) this.location.back();
    else this.router.navigate(["/"]).catch(this.report);
  }

  protected onEscape(event: Event): void {
    if (event.defaultPrevented || inOverlay(event.target)) return;
    this.cancel();
  }

  protected async remove(): Promise<void> {
    const connection = this.saved();
    if (!connection) return;
    const confirmed = await this.confirm.ask({
      title: $localize`:@@connections.delete.title:Delete “${connection.name}:name:”?`,
      message: $localize`:@@connections.delete.body:Its token is removed from the keychain.`,
      confirmLabel: $localize`:@@connections.delete.confirm:Delete`,
      kind: "danger",
    });
    if (!confirmed) return;
    try {
      await this.facade.remove(connection.id);
      this.switcher.reload();
      this.form.markAsPristine();
      const rest = await this.facade.list();
      await this.router.navigate([rest.length === 0 ? "/welcome" : "/inbox"]);
    } catch (error) {
      this.bannerError.set(AppError.from(error));
    }
  }

  private save(): Promise<ConnectionResponse> {
    const connection = this.saved();
    const values = this.form.getRawValue();
    return connection
      ? this.facade.update(connection.id, updateRequest(values))
      : this.facade.create(createRequest(values));
  }

  private fail(error: AppError): void {
    const { serverUrl, project } = this.form.getRawValue();
    const failure = placeFailure(
      error,
      serverUrl,
      project,
      this.guide()?.requiredScopes,
    );
    if (failure.banner !== undefined)
      this.bannerError.set(
        // A form-specific code: the generic error text must not replace the host-aware banner (UI.md §7).
        new AppError(error.status, "connections.form.banner", failure.banner),
      );
    this.scopeLink.set(failure.scopeLink);
    this.scopeErrorUrl.set(error.tokenPageUrl);
    setServerErrors(this.form, failure.fields);
    this.focusFirstError();
  }

  private focusFirstError(): void {
    focusFirstError(this.host.nativeElement, this.form);
  }

  /** Lets each kit field mark itself touched after markAllAsTouched, so its error state updates. */
  private touchFields(): void {
    this.host.nativeElement
      .querySelectorAll<HTMLElement>(
        "dsw-form-field input, dsw-form-field textarea, dsw-form-field mat-select",
      )
      .forEach((element) => element.dispatchEvent(new Event("blur")));
  }

  private focusField(name: FormField): boolean {
    return focusField(this.host.nativeElement, name);
  }

  private async listProjects(request: ProjectListRequest): Promise<void> {
    const key = JSON.stringify(request);
    if (key === this.listedFor) return;
    this.listedFor = key;
    const current = ++this.projectsRequest;
    this.projectsLoading.set(true);
    try {
      const projects = await this.facade.projects(request);
      if (current !== this.projectsRequest) return;
      this.projects.set(projects);
      this.projectsError.set(undefined);
      const [only] = projects;
      const project = this.form.controls.project;
      if (projects.length === 1 && only && project.value.trim() === "")
        project.setValue(only.name);
    } catch (error) {
      if (current !== this.projectsRequest) return;
      this.projects.set([]);
      this.projectsError.set(AppError.from(error));
    } finally {
      if (current === this.projectsRequest) this.projectsLoading.set(false);
    }
  }

  private async load(id: string | undefined): Promise<void> {
    const request = ++this.loadRequest;
    this.bannerError.set(undefined);
    this.scopeLink.set(false);
    this.scopeErrorUrl.set(undefined);
    this.saved.set(undefined);
    this.form.reset({ providerKind: this.form.controls.providerKind.value });
    // Add: no switcher until the list says there are connections (no flash on first launch).
    const previousBare = this.topBar.bare();
    if (id === undefined) this.topBar.setBare(true);
    try {
      const connections = await this.facade.list();
      if (request !== this.loadRequest) return;
      // With connections, the top bar keeps its switcher menu, as on the Inbox.
      this.topBar.setBare(connections.length === 0);
    } catch {
      if (request === this.loadRequest) {
        this.topBar.setBare(previousBare);
      }
    }
    if (id === undefined) return;
    try {
      const connection = await this.facade.get(id);
      if (request !== this.loadRequest) return;
      this.saved.set(connection);
      patchFromConnection(this.form, connection);
    } catch (error) {
      if (request === this.loadRequest)
        this.bannerError.set(AppError.from(error));
    }
  }
}
