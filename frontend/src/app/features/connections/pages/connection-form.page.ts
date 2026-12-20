import { Location } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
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
import { LucideEye, LucideEyeOff } from "@lucide/angular";
import { firstValueFrom } from "rxjs";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { FooterStatus } from "../../../core/shell/footer-status";
import { TopBar } from "../../../core/shell/top-bar";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { AppError } from "../../../shared/util/app-error";
import {
  FORM_FIELDS,
  createConnectionForm,
  createRequest,
  FormField,
  defaultName,
  fieldMessage,
  patchFromConnection,
  placeFailure,
  setServerErrors,
  required,
  updateRequest,
  tokenPageUrl,
} from "../data/connection-form.model";
import type { ConnectionResponse } from "../data/connections.facade";
import { ConnectionsFacade, CredentialKind } from "../data/connections.facade";
import { DeleteConnectionDialogComponent } from "../ui/delete-connection-dialog.component";

/** Add (`connections/new`) or edit (`connections/:id`) a connection; Test and save checks the credential before saving. */
@Component({
  selector: "app-connection-form-page",
  imports: [
    ErrorMessageComponent,
    LucideEye,
    LucideEyeOff,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
  ],
  host: { "(keydown.escape)": "onEscape($event)" },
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
  protected readonly isEdit = computed(() => this.id() !== undefined);
  protected readonly testing = signal(false);
  protected readonly showToken = signal(false);
  protected readonly bannerError = signal<AppError | undefined>(undefined);
  private loadRequest = 0;
  private readonly saved = signal<ConnectionResponse | undefined>(undefined);

  protected readonly form = createConnectionForm();

  private readonly values = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });
  /** The token field shows when the chosen provider authenticates with a personal access token. */
  protected readonly usesToken = computed(() => {
    const kind = this.values().providerKind;
    return (
      this.providers()
        .find((p) => p.kind === kind)
        ?.capabilities.credentialKinds.includes(
          CredentialKind.PERSONAL_ACCESS_TOKEN,
        ) ?? false
    );
  });
  protected readonly tokenUrl = computed(() =>
    tokenPageUrl(this.values().serverUrl ?? ""),
  );
  protected readonly namePlaceholder = computed(
    () =>
      defaultName(this.values().serverUrl ?? "", this.values().project ?? "") ||
      $localize`:@@connections.form.name.placeholder:Organization / Project`,
  );
  protected readonly revealLabel = computed(() =>
    this.showToken()
      ? $localize`:@@connections.form.token.hide:Hide token`
      : $localize`:@@connections.form.token.show:Show token`,
  );
  protected readonly scopeLink = signal(false);

  constructor() {
    const hints = inject(ShortcutHints);
    const status = inject(FooterStatus);
    hints.setHints(
      $localize`:@@connections.form.hints:Enter Save · Esc Cancel`,
    );
    status.setSource(
      signal(
        $localize`:@@connections.form.status:The token is stored only in the system keychain`,
      ),
    );
    inject(DestroyRef).onDestroy(() => {
      hints.setHints(undefined);
      status.setSource(undefined);
      this.topBar.setBare(false);
      this.topBar.setConnection(undefined);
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
    afterNextRender(() =>
      this.focusField(
        this.focus() === "token" ? FormField.Token : FormField.Provider,
      ),
    );
  }

  protected message(name: FormField): string {
    return fieldMessage(name, this.form.controls[name].errors);
  }

  protected async submit(): Promise<void> {
    if (this.testing()) return;
    this.bannerError.set(undefined);
    this.scopeLink.set(false);
    this.form.markAllAsTouched();
    if (this.form.invalid) return this.focusFirstError();
    this.testing.set(true);
    try {
      await this.save();
      this.switcher.reload();
      await this.router.navigate(["/review"]);
    } catch (error) {
      this.fail(AppError.from(error));
    } finally {
      this.testing.set(false);
    }
  }

  protected cancel(): void {
    const state = this.location.getState() as { navigationId?: number } | null;
    if ((state?.navigationId ?? 0) > 1) this.location.back();
    else void this.router.navigate(["/"]);
  }

  protected onEscape(event: Event): void {
    if (event.defaultPrevented) return;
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
      await this.router.navigate([rest.length === 0 ? "/welcome" : "/review"]);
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
    const failure = placeFailure(error, serverUrl, project);
    if (failure.banner !== undefined)
      this.bannerError.set(
        // A form-specific code: the generic error text must not replace the host-aware banner (UI.md §7).
        new AppError(error.status, "connections.form.banner", failure.banner),
      );
    this.scopeLink.set(failure.scopeLink);
    setServerErrors(this.form, failure.fields);
    this.focusFirstError();
  }

  private focusFirstError(): void {
    const name = FORM_FIELDS.find((f) => this.form.controls[f].invalid);
    if (name) this.focusField(name);
  }

  private focusField(name: FormField): void {
    this.host.nativeElement
      .querySelector<HTMLElement>(`[formcontrolname="${name}"]`)
      ?.focus();
  }

  private async load(id: string | undefined): Promise<void> {
    const request = ++this.loadRequest;
    this.bannerError.set(undefined);
    this.saved.set(undefined);
    this.form.reset({ providerKind: this.form.controls.providerKind.value });
    // Add: no switcher until the list says there are connections (no flash on first launch).
    const previousBare = this.topBar.bare();
    if (id === undefined) this.topBar.setBare(true);
    try {
      const connections = await this.facade.list();
      if (request !== this.loadRequest) return;
      this.topBar.setBare(connections.length === 0);
      this.topBar.setConnection(connections.find((c) => c.active)?.name);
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
