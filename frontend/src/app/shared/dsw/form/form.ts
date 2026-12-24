// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
import {
  afterNextRender,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  Injector,
  input,
} from "@angular/core";
import { ControlContainer } from "@angular/forms";
import { filter, take, takeUntil, type Subscription } from "rxjs";
import { EyebrowDirective } from "../eyebrow/eyebrow";

const FOCUSABLE =
  "input:not([type=hidden]), textarea, select, mat-select, button, [tabindex]";

/**
 * The first invalid field in DOM order, by Angular's `ng-invalid` class. A group counts only with no invalid field in
 * it.
 */
function firstInvalid(form: HTMLElement): HTMLElement | undefined {
  const invalid = [...form.querySelectorAll<HTMLElement>(".ng-invalid")];
  return invalid.find(
    (el) => !invalid.some((other) => other !== el && el.contains(other)),
  );
}

/**
 * A form's one layout: one column, `group` space between its children, fields as wide as the column, which is at most
 * `--dsw-form-width` and sits at the start. Its error message stands between the last field and the actions. A
 * search box or a one-line bar form is not one. In a dialog it stands in `dswDialogContent`, and the submit button in
 * `dswDialogActions` names it: `<button type="submit" form="profile" dswButton>`.
 *
 * A refused submit moves focus to the first invalid field: at once when the reactive form is invalid, or when errors are
 * set on it later (a server's answer), unless the user has edited the form or moved in it since.
 *
 *     <form dswForm [formGroup]="form" (ngSubmit)="save()">
 *       <dsw-form-field formControlName="name" label="Name" />
 *       <div dswFormRow>…two or three short fields…</div>
 *       <dsw-form-group heading="Social links">…fields…</dsw-form-group>
 *       <app-error-message [error]="error()" />
 *       <div dswFormActions>
 *         <button type="submit" dswButton>Save</button>
 *         <button type="button" dswButton="quiet" (click)="cancel()">Cancel</button>
 *       </div>
 *     </form>
 */
@Directive({
  selector: "form[dswForm]",
  host: {
    class: "dsw-form",
    "(submit)": "onSubmit()",
    "(focusin)": "stopWaiting()",
  },
})
export class DswFormDirective {
  private readonly form =
    inject<ElementRef<HTMLFormElement>>(ElementRef).nativeElement;
  private readonly container = inject(ControlContainer, {
    optional: true,
    self: true,
  });
  private readonly injector = inject(Injector);
  private readonly view = inject(ChangeDetectorRef);
  /** Listens for errors that arrive after the submit. */
  private waiting: Subscription | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.stopWaiting();
    });
  }

  protected stopWaiting(): void {
    this.waiting?.unsubscribe();
  }

  protected onSubmit(): void {
    this.stopWaiting();
    const control = this.container?.control;
    if (!control) return;
    // After every submit listener: the app's own may refuse, or drop an old server error.
    this.afterRender(() => {
      if (control.invalid) {
        this.focusInvalid();
        return;
      }
      this.waiting = control.statusChanges
        .pipe(
          takeUntil(control.valueChanges),
          filter((status) => status === "INVALID"),
          take(1),
        )
        .subscribe(() => {
          this.afterRender(() => {
            this.focusInvalid();
          });
        });
    });
  }

  /** The `ng-invalid` classes are current once the view has rendered. */
  private afterRender(run: () => void): void {
    this.view.markForCheck();
    afterNextRender(run, { injector: this.injector });
  }

  private focusInvalid(): void {
    const field = firstInvalid(this.form);
    const target = field?.matches(FOCUSABLE)
      ? field
      : field?.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus();
  }
}

/** Fields under one heading: a real `fieldset` named by its `legend`, set apart from what stands before and after. */
@Component({
  selector: "dsw-form-group",
  imports: [EyebrowDirective],
  template: `
    <fieldset class="dsw-form-fieldset">
      <legend class="dsw-form-legend" dswEyebrow>{{ heading() }}</legend>
      <ng-content />
    </fieldset>
  `,
  host: { class: "dsw-form-group" },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DswFormGroupComponent {
  /** The group's name, shown as its legend. */
  readonly heading = input.required<string>();
}

/** Short fields side by side, in equal columns; they wrap where a field would get too narrow. */
@Directive({
  selector: "[dswFormRow]",
  host: { class: "dsw-form-row" },
})
export class DswFormRowDirective {}

/** The form's last row, on the fields' left edge: the main button first, then a `quiet` Cancel. It wraps. */
@Directive({
  selector: "[dswFormActions]",
  host: { class: "dsw-form-actions" },
})
export class DswFormActionsDirective {}

/** The kit form's parts: import `DSW_FORM`. */
export const DSW_FORM = [
  DswFormDirective,
  DswFormGroupComponent,
  DswFormRowDirective,
  DswFormActionsDirective,
] as const;
