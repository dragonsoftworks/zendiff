import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { inOverlay } from "../../../shared/util/overlay";
import { Location } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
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
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import { Router } from "@angular/router";
import { firstValueFrom } from "rxjs";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { FooterStatus } from "../../../core/shell/footer-status";
import { TopBar } from "../../../core/shell/top-bar";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { AppError } from "../../../shared/util/app-error";
import {
  clearServerErrors,
  createConnectionForm,
  createRequest,
  FormField,
  fieldMessage,
  patchFromConnection,
  setServerErrors,
  required,
  updateRequest,
} from "../data/connection-form.model";
import { focusField, focusFirstError } from "./connection-form.focus";
import { providerHints } from "./connection-form.hints";
import { placeFailure } from "../data/connection-form.failure";
import type { ConnectionResponse } from "../data/connections.facade";
import {
  ConnectionSavedError,
  ConnectionsFacade,
  CredentialKind,
} from "../data/connections.facade";
import { DeleteConnectionDialogComponent } from "../ui/delete-connection-dialog.component";
import { IconComponent } from "../../../shared/ui/icon/icon.component";

/** Add (`connections/new`) or edit (`connections/:id`) a connection; Test and save checks the credential before saving. */
import { TokenLinkComponent } from "../../../shared/ui/token-link.component";

@Component({
  selector: "app-connection-form-page",
  imports: [
    TokenLinkComponent,
    IconComponent,
    ErrorMessageComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
  ],
  host: { "(document:keydown.escape)": "onEscape($event)" },
  templateUrl: "./connection-form.page.html",
  styleUrl: "./connection-form.page.scss",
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
  private readonly dialog = inject(MatDialog);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly topBar = inject(TopBar);

  protected readonly Field = FormField;
  protected readonly providers = this.facade.providers;
  protected readonly providersError = this.facade.providersError;
  private readonly saved = signal<ConnectionResponse | undefined>(undefined);
  /** Editing a saved connection: from the route, or after a create that saved but did not activate. */
  protected readonly isEdit = computed(
    () => this.id() !== undefined || this.saved() !== undefined,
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
    inject(DestroyRef).onDestroy(() => {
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
      untracked(() => void this.load(id));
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

  protected message(name: FormField): string {
    return fieldMessage(name, this.form.controls[name].errors);
  }

  protected async submit(): Promise<void> {
    if (this.testing() || !this.ready()) return;
    this.bannerError.set(undefined);
    this.scopeLink.set(false);
    this.scopeErrorUrl.set(undefined);
    clearServerErrors(this.form);
    this.form.markAllAsTouched();
    if (this.form.invalid) return this.focusFirstError();
    this.testing.set(true);
    try {
      await this.save();
      this.switcher.reload();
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
    else void this.router.navigate(["/"]);
  }

  protected onEscape(event: Event): void {
    if (event.defaultPrevented || inOverlay(event.target)) return;
    this.cancel();
  }

  protected async remove(): Promise<void> {
    const connection = this.saved();
    if (!connection) return;
    const ref = this.dialog.open(DeleteConnectionDialogComponent, {
      data: { name: connection.name },
    });
    if (!(await firstValueFrom(ref.afterClosed()))) return;
    try {
      await this.facade.remove(connection.id);
      this.switcher.reload();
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
      ? this.facade.update(connection.id, updateRequest(values, connection))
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

  private focusField(name: FormField): boolean {
    return focusField(this.host.nativeElement, name);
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
