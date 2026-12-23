// Copied from dsw-guidelines presets/angular @ v1.0.0-851-gc7c22e1; do not edit, rerun bin/preset.
import { NgTemplateOutlet } from "@angular/common";
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import type { ControlValueAccessor } from "@angular/forms";
import { FormControl, NgControl, ReactiveFormsModule } from "@angular/forms";
import { ErrorStateMatcher } from "@angular/material/core";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { ButtonDirective } from "../button/button";
import { IconComponent } from "../icon/icon.component";
import type { DswIconName } from "../icon/icons";

/** The form field sizes: md is the 40 px Material outline field; sm is the 34 px plain kit input. */
export enum DswFormFieldSize {
  Md = "md",
  Sm = "sm",
}

/** Matches Material's error state to the kit's dynamic error rule. */
class FieldErrorMatcher extends ErrorStateMatcher {
  private readonly hasError: () => boolean;

  constructor(hasError: () => boolean) {
    super();
    this.hasError = hasError;
  }

  override isErrorState(): boolean {
    return this.hasError();
  }
}

let nextFieldId = 0;

/**
 * The compact kit input directive: `<input dswInput>`, styled by `input.scss`, which `styles.scss` loads once:
 * `@use "./app/shared/dsw/form-field/input";`. 34 px tall, space-1h/space-2 padding, outline hairline and 2 px corners.
 * Add `trailing` when suffix content sits beside it, so the inline end padding grows to 64 px
 * (Zendiff's "Filter changed files"; without trailing content the padding is 6 px 8 px).
 */
@Directive({
  selector: "input[dswInput]",
  host: {
    class: "dsw-input",
    "[class.dsw-input-trailing]": "trailing()",
  },
})
export class DswInputDirective {
  /** Suffix content sits beside the input: reserve 64 px at the inline end. */
  readonly trailing = input(false, { transform: booleanAttribute });
}

/**
 * The kit form field (kit.md "Form field"): one API over Material's outline `mat-form-field` (md, 40 px, styled through
 * `mat.form-field-overrides` in the theme) and the compact plain `input[dswInput]` (sm, 34 px). It works as a reactive
 * form control (`[formControl]` / `formControlName`), has prefix and suffix icon slots, an optional clear button, and
 * dynamic hint/error text that replaces the hint while the control is invalid and touched.
 *
 *     <dsw-form-field [formControl]="filter" prefixIcon="search" placeholder="Filter open PRs…" clearable />
 *     <dsw-form-field [formControl]="url" size="sm" label="Server URL" hint="On-premises URL" error="Enter the server URL." />
 */
@Component({
  selector: "dsw-form-field",
  imports: [
    ButtonDirective,
    DswInputDirective,
    IconComponent,
    MatFormFieldModule,
    MatInputModule,
    NgTemplateOutlet,
    ReactiveFormsModule,
  ],
  host: { class: "dsw-form-field" },
  template: `
    <ng-template #clearButton>
      <button
        dswButton="quiet"
        icon
        size="xs"
        type="button"
        class="clear"
        aria-label="Clear"
        i18n-aria-label="@@dsw.form-field.clear"
        (click)="clear()"
      >
        <svg appIcon name="x"></svg>
      </button>
    </ng-template>
    @if (size() === "sm") {
      <div class="compact" [class.compact-disabled]="isDisabled()">
        @if (label()) {
          <label class="label" [for]="fieldId()">{{ label() }}</label>
        }
        <div class="control">
          @if (prefixIcon()) {
            <svg appIcon [name]="prefixIcon()" class="compact-prefix"></svg>
          }
          <input
            dswInput
            [class.dsw-input-prefix]="hasPrefix()"
            [trailing]="hasTrailing()"
            [id]="fieldId()"
            [type]="type()"
            [value]="value()"
            [placeholder]="placeholder()"
            [attr.aria-label]="
              ariaLabel() || (label() ? null : placeholder() || null)
            "
            [attr.autocomplete]="autocomplete() || null"
            [readonly]="readOnly()"
            [required]="required()"
            [disabled]="isDisabled()"
            (input)="handleInput($event)"
            (blur)="handleBlur()"
          />
          @if (hasTrailing()) {
            <span class="trailing">
              @if (suffixIcon()) {
                <svg appIcon [name]="suffixIcon()" class="suffix"></svg>
              }
              @if (clearVisible()) {
                <ng-container [ngTemplateOutlet]="clearButton" />
              }
            </span>
          }
        </div>
        @if (message()) {
          <span class="subscript" [class.subscript-error]="showError()">
            {{ message() }}
          </span>
        }
      </div>
    } @else {
      <mat-form-field
        class="field"
        appearance="outline"
        subscriptSizing="dynamic"
      >
        @if (label()) {
          <mat-label>{{ label() }}</mat-label>
        }
        @if (prefixIcon()) {
          <svg
            appIcon
            [name]="prefixIcon()"
            matPrefix
            class="field-prefix"
          ></svg>
        }
        <input
          matInput
          [formControl]="materialControl"
          [id]="fieldId()"
          [type]="type()"
          [placeholder]="placeholder()"
          [attr.aria-label]="
            ariaLabel() || (label() ? null : placeholder() || null)
          "
          [attr.autocomplete]="autocomplete() || null"
          [readonly]="readOnly()"
          [required]="required()"
          [errorStateMatcher]="errorMatcher"
          (input)="handleInput($event)"
          (blur)="handleBlur()"
        />
        @if (suffixIcon()) {
          <svg appIcon [name]="suffixIcon()" matSuffix class="suffix"></svg>
        }
        @if (clearVisible()) {
          <span matSuffix class="clear-suffix">
            <ng-container [ngTemplateOutlet]="clearButton" />
          </span>
        }
        @if (hint()) {
          <mat-hint>{{ hint() }}</mat-hint>
        }
        @if (error()) {
          <mat-error>{{ error() }}</mat-error>
        }
      </mat-form-field>
    }
  `,
  styleUrl: "./form-field.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormFieldComponent implements ControlValueAccessor {
  /** `md` (default): Material outline mat-form-field, 40 px. `sm`: plain `input[dswInput]`, 34 px. */
  readonly size = input<`${DswFormFieldSize}`>(DswFormFieldSize.Md);
  /** The floating label (md) or the label above the compact input (sm). */
  readonly label = input("");
  /** Placeholder text shown while empty. */
  readonly placeholder = input("");
  /** Hint text shown below the field while valid; replaced by `error` when invalid and touched. */
  readonly hint = input("");
  /** Error text shown when the control is invalid and touched. */
  readonly error = input("");
  /** Kit icon name drawn in the prefix slot. */
  readonly prefixIcon = input<DswIconName | "">("");
  /** Kit icon name drawn in the suffix slot. */
  readonly suffixIcon = input<DswIconName | "">("");
  /** Show a clear button while the field has a value: clears the value, marks touched and refocuses the input. */
  readonly clearable = input(false, { transform: booleanAttribute });
  /** Input type (`text`, `search`, `email`, ...). */
  readonly type = input("text");
  /** Optional explicit id; an id is generated for label association when empty. */
  readonly inputId = input("");
  /** Accessible label used when no visible label exists. */
  readonly ariaLabel = input("");
  readonly autocomplete = input("");
  readonly required = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });

  /** Fires after the clear button resets the value. */
  readonly cleared = output();

  private readonly ngControl = inject(NgControl, {
    self: true,
    optional: true,
  });
  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly autoId = `dsw-field-${++nextFieldId}`;
  private readonly formDisabled = signal(false);
  private readonly touched = signal(false);
  private readonly value = signal("");
  /** Material's input needs its own control so the outline field can read error and disabled state. */
  private readonly materialControl = new FormControl("", { nonNullable: true });
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  protected readonly fieldId = computed(() => this.inputId() || this.autoId);
  protected readonly isDisabled = computed(() => this.formDisabled());
  protected readonly clearVisible = computed(
    () => this.clearable() && this.value() !== "" && !this.isDisabled(),
  );
  protected readonly hasPrefix = computed(() => Boolean(this.prefixIcon()));
  protected readonly hasTrailing = computed(
    () => Boolean(this.suffixIcon()) || this.clearVisible(),
  );
  /** Material asks this for the error state; it mirrors the kit's dynamic error rule. */
  protected readonly errorMatcher: ErrorStateMatcher = new FieldErrorMatcher(
    () => this.showError(),
  );

  constructor() {
    if (this.ngControl) {
      this.ngControl.valueAccessor = this;
    }
    effect(() => {
      if (this.isDisabled()) this.materialControl.disable({ emitEvent: false });
      else this.materialControl.enable({ emitEvent: false });
    });
  }

  writeValue(value: unknown): void {
    const next =
      typeof value === "string"
        ? value
        : value == null
          ? ""
          : typeof value === "number" || typeof value === "boolean"
            ? `${value}`
            : "";
    this.value.set(next);
    this.materialControl.setValue(next, { emitEvent: false });
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled.set(isDisabled);
  }

  protected handleInput(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.value.set(target.value);
    this.onChange(target.value);
  }

  protected handleBlur(): void {
    this.touched.set(true);
    this.onTouched();
  }

  /** Clears the value, notifies the form model, emits `cleared` and returns focus to the input. */
  clear(): void {
    this.value.set("");
    this.materialControl.setValue("", { emitEvent: false });
    this.handleBlur();
    this.onChange("");
    this.cleared.emit();
    this.host.querySelector<HTMLInputElement>("input")?.focus();
  }

  protected invalid(): boolean {
    const control = this.ngControl;
    return (
      control?.invalid === true && (control.touched === true || this.touched())
    );
  }

  protected showError(): boolean {
    return this.invalid() && this.error() !== "";
  }

  protected message(): string {
    return this.showError() ? this.error() : this.hint();
  }
}
