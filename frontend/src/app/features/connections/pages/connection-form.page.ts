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
import type { AbstractControl, ValidationErrors } from "@angular/forms";
import { FormControl, FormGroup, ReactiveFormsModule } from "@angular/forms";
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
  FormField,
  defaultName,
  parseServerUrl,
  placeFailure,
  tokenPageUrl,
} from "../data/connection-form.model";
import type { ConnectionResponse } from "../data/connections.facade";
import { ConnectionsFacade } from "../data/connections.facade";
import { DeleteConnectionDialogComponent } from "../ui/delete-connection-dialog.component";

function validUrl(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value.trim();
  return value === "" || parseServerUrl(value) ? null : { url: true };
}

function required(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() === "" ? { required: true } : null;
}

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
  protected readonly isEdit = computed(() => this.id() !== undefined);
  protected readonly testing = signal(false);
  protected readonly showToken = signal(false);
  protected readonly banner = signal<string | undefined>(undefined);
  protected readonly bannerError = signal<AppError | undefined>(undefined);
  private readonly saved = signal<ConnectionResponse | undefined>(undefined);

  protected readonly form = new FormGroup({
    providerKind: new FormControl("", {
      nonNullable: true,
      validators: [required],
    }),
    serverUrl: new FormControl("", {
      nonNullable: true,
      validators: [required, validUrl],
    }),
    project: new FormControl("", { nonNullable: true, validators: [required] }),
    token: new FormControl("", { nonNullable: true }),
    name: new FormControl("", { nonNullable: true }),
  });

  private readonly values = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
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
      if (first && this.form.controls.providerKind.value === "")
        this.form.controls.providerKind.setValue(first.kind);
    });
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.form.controls.token.setValidators(
          id === undefined ? required : [],
        );
        this.form.controls.token.updateValueAndValidity();
        void this.load(id);
      });
    });
    afterNextRender(() =>
      this.focusField(
        this.focus() === "token" ? FormField.Token : FormField.Provider,
      ),
    );
  }

  protected message(name: FormField): string {
    const errors = this.form.controls[name].errors;
    if (!errors) return "";
    if (typeof errors["server"] === "string") return errors["server"];
    if (errors["required"])
      return name === FormField.ServerUrl
        ? $localize`:@@connections.form.error.url-required:Enter the server URL`
        : $localize`:@@connections.form.error.required:Enter a value`;
    if (errors["url"])
      return $localize`:@@connections.form.error.url-invalid:Enter a full URL starting with https://`;
    return "";
  }

  protected async submit(): Promise<void> {
    if (this.testing()) return;
    this.banner.set(undefined);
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
      this.banner.set(undefined);
      this.bannerError.set(AppError.from(error));
    }
  }

  private save(): Promise<ConnectionResponse> {
    const { providerKind, serverUrl, project, token, name } =
      this.form.getRawValue();
    const base = {
      providerKind,
      serverUrl: serverUrl.trim(),
      project: project.trim(),
      ...(name.trim() ? { name: name.trim() } : {}),
    };
    const connection = this.saved();
    if (connection)
      return this.facade.update(connection.id, {
        ...base,
        ...(token.trim() ? { token: token.trim() } : {}),
        version: connection.version,
      });
    return this.facade.create({ ...base, token: token.trim() });
  }

  private fail(error: AppError): void {
    const { serverUrl, project } = this.form.getRawValue();
    const failure = placeFailure(error, serverUrl, project);
    this.banner.set(failure.banner);
    this.scopeLink.set(failure.scopeLink);
    for (const [name, text] of Object.entries(failure.fields)) {
      const control = this.form.controls[name as FormField];
      control.setErrors({ server: text });
      control.markAsTouched();
    }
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
    this.banner.set(undefined);
    this.bannerError.set(undefined);
    const connections = await this.facade.list().catch(() => []);
    const active = connections.find((c) => c.active);
    this.topBar.setBare(connections.length === 0);
    this.topBar.setConnection(active?.name);
    if (id === undefined) return;
    try {
      const connection = await this.facade.get(id);
      this.saved.set(connection);
      this.form.patchValue({
        providerKind: connection.providerKind,
        serverUrl: connection.serverUrl,
        project: connection.project,
        name: connection.name,
      });
    } catch (error) {
      this.banner.set(undefined);
      this.bannerError.set(AppError.from(error));
    }
  }
}
