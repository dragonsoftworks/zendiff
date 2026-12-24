// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-217-g6edcfa6a; rerun bin/preset.
// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-23-g1c591ae1; rerun bin/preset.
import { NgTemplateOutlet } from "@angular/common";
import {
  type AfterViewInit,
  booleanAttribute,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  contentChild,
  Directive,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  numberAttribute,
  output,
  signal,
  type Signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import type { ControlValueAccessor } from "@angular/forms";
import {
  FormControl,
  FormResetEvent,
  FormSubmittedEvent,
  NgControl,
  ReactiveFormsModule,
  TouchedChangeEvent,
} from "@angular/forms";
import { merge, scan } from "rxjs";
import { ErrorStateMatcher } from "@angular/material/core";
import {
  MatAutocompleteModule,
  MatAutocompleteTrigger,
} from "@angular/material/autocomplete";
import {
  MatFormFieldControl,
  MatFormFieldModule,
} from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSelect, MatSelectModule } from "@angular/material/select";
import { ButtonDirective } from "../button/button";
import { IconComponent } from "../icon/icon.component";
import type { DswIconName } from "../icon/icons";

import { DswFocusZoom } from "./focus-zoom";
/** The form field sizes, drawn as high as a `dswButton` of the same size (`--dsw-fill-md`, `--dsw-fill-sm`). */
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

/** What the field hosts: a text input (default), a multi-line text area, a Material select or an input with a Material autocomplete (`options` fill the list). */
export enum DswFormFieldKind {
  Text = "text",
  Textarea = "textarea",
  Select = "select",
  Autocomplete = "autocomplete",
}

/** One entry of a select field. */
export interface DswFieldOption {
  readonly value: string;
  readonly label: string;
}

/**
 * Marks the content projected into the field's suffix slot (an icon button, a status glyph):
 * `<button type="button" dswButton="quiet" icon dswFieldSuffix aria-label="Show">…</button>`. It sits after the suffix icon and clear button.
 * A button without a `size` is `xs` there, which fits both field sizes.
 */
@Directive({ selector: "[dswFieldSuffix]" })
export class DswFieldSuffixDirective {}

/**
 * Hint markup for the field: `<ng-template dswFieldHint>Stored in the keychain. <a href="…">Docs</a></ng-template>`.
 * It replaces the `hint` text in the line under the field (`.message`).
 */
@Directive({ selector: "ng-template[dswFieldHint]" })
export class DswFieldHintDirective {
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

/**
 * Error markup for the field: `<ng-template dswFieldError>Missing scope. <a href="…">Create token</a></ng-template>`.
 * It replaces the `error` text in the line under the field (`.message.error`), shown while the control is invalid and touched.
 */
@Directive({ selector: "ng-template[dswFieldError]" })
export class DswFieldErrorDirective {
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

let nextFieldId = 0;

/** Public form events as state: submitted since the last reset, resets so far, and a tick per touched change. */
interface FormEventState {
  readonly submitted: boolean;
  readonly resets: number;
  readonly ticks: number;
}

const NO_FORM_EVENTS: FormEventState = {
  submitted: false,
  resets: 0,
  ticks: 0,
};

function foldFormEvent(state: FormEventState, event: unknown): FormEventState {
  if (event instanceof FormSubmittedEvent)
    return { ...state, submitted: true, ticks: state.ticks + 1 };
  if (event instanceof FormResetEvent)
    return {
      submitted: false,
      resets: state.resets + 1,
      ticks: state.ticks + 1,
    };
  if (event instanceof TouchedChangeEvent)
    return { ...state, ticks: state.ticks + 1 };
  return state;
}

/**
 * The plain kit input: `<input dswInput>`, styled by `input.scss`, which `styles.scss` loads once:
 * `@use "./app/shared/dsw/form-field/input";`. It looks as `dsw-form-field` without a label does: sm without a context, the size of the
 * container in a `data-dsw-size` container or a top bar.
 * Add `leading` when an icon lies over its start and `trailing` when something lies over its end: the padding on that
 * side makes room for it.
 */
@Directive({
  selector: "input[dswInput]",
  host: {
    class: "dsw-input",
    "[class.dsw-input-prefix]": "leading()",
    "[class.dsw-input-trailing]": "trailing()",
  },
})
export class DswInputDirective {
  /** An icon lies over the input's start: reserve its room. */
  readonly leading = input(false, { transform: booleanAttribute });
  /** Suffix content lies over the input's end: reserve its room. */
  readonly trailing = input(false, { transform: booleanAttribute });

  constructor() {
    inject(DswFocusZoom);
  }
}

/**
 * The kit form field (`blueprints/kit/kit.md`): one API over Material's outline `mat-form-field`, styled through
 * `mat.form-field-overrides` in the theme. It works as a reactive form control (`[formControl]` / `formControlName`), has
 * prefix and suffix icon slots, an optional clear button, and dynamic hint/error text that replaces the hint while the
 * control is invalid and touched. Every kind has the same height at a size. In a row with other controls the row aligns
 * its children at the start, so a hint or error that appears below the field moves none of them.
 *
 *     <dsw-form-field [formControl]="filter" prefixIcon="search" placeholder="Filter open PRs…" clearable />
 *     <dsw-form-field [formControl]="url" size="sm" label="Server URL" hint="On-premises URL" error="Enter the server URL." />
 */
@Component({
  selector: "dsw-form-field",
  imports: [
    ButtonDirective,
    IconComponent,
    MatAutocompleteModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    NgTemplateOutlet,
    ReactiveFormsModule,
  ],
  host: {
    class: "dsw-form-field",
    "[attr.data-dsw-size]": "size() || null",
    "(click)": "handleClick($event)",
  },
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
    @if (label()) {
      <label class="label" [id]="labelId()" [attr.for]="fieldId()"
        >{{ label() }}
        @if (required()) {
          <span aria-hidden="true">*</span>
        }
      </label>
    }
    <div class="box">
      <mat-form-field
        class="field"
        appearance="outline"
        subscriptSizing="dynamic"
      >
        @if (prefixIcon()) {
          <svg
            appIcon
            [name]="prefixIcon()"
            size="sm"
            matPrefix
            class="field-prefix"
          ></svg>
        }
        @if (kind() === "select") {
          <mat-select
            [formControl]="materialControl"
            [aria-labelledby]="label() ? labelId() : ''"
            [id]="fieldId()"
            [aria-describedby]="describedBy()"
            [placeholder]="placeholder()"
            [attr.aria-label]="
              ariaLabel() || (label() ? null : placeholder() || null)
            "
            [required]="required()"
            [errorStateMatcher]="errorMatcher"
            (selectionChange)="handleSelect($event.value)"
            (closed)="handleBlur()"
          >
            @for (option of options(); track option.value) {
              <mat-option [value]="option.value">{{ option.label }}</mat-option>
            }
          </mat-select>
        } @else if (kind() === "textarea") {
          <textarea
            matInput
            [attr.rows]="rows()"
            [attr.maxlength]="maxlength()"
            [formControl]="materialControl"
            [id]="fieldId()"
            [aria-describedby]="describedBy()"
            [placeholder]="placeholder()"
            [attr.aria-label]="
              ariaLabel() || (label() ? null : placeholder() || null)
            "
            [readonly]="readOnly()"
            [required]="required()"
            [errorStateMatcher]="errorMatcher"
            (input)="handleInput($event)"
            (blur)="handleBlur()"
          ></textarea>
        } @else if (kind() === "autocomplete") {
          <input
            #nativeInput
            matInput
            [formControl]="materialControl"
            [id]="fieldId()"
            [aria-describedby]="describedBy()"
            [placeholder]="placeholder()"
            [attr.aria-label]="
              ariaLabel() || (label() ? null : placeholder() || null)
            "
            [attr.autocomplete]="autocomplete() || 'off'"
            [readonly]="readOnly()"
            [required]="required()"
            [errorStateMatcher]="errorMatcher"
            [matAutocomplete]="suggestions"
            (input)="handleInput($event)"
            (focus)="focused.emit()"
            (blur)="handleBlur()"
          />
          <mat-autocomplete
            #suggestions="matAutocomplete"
            (optionSelected)="handleSelect($event.option.value)"
          >
            @for (option of options(); track option.value) {
              <mat-option [value]="option.value">{{ option.label }}</mat-option>
            }
          </mat-autocomplete>
        } @else {
          <span class="line">
            <input
              #nativeInput
              matInput
              [formControl]="materialControl"
              [id]="fieldId()"
              [aria-describedby]="describedBy()"
              [type]="type()"
              [placeholder]="placeholder()"
              [attr.aria-label]="
                ariaLabel() || (label() ? null : placeholder() || null)
              "
              [name]="name()"
              [attr.inputmode]="inputmode() || null"
              [attr.maxlength]="maxlength()"
              [attr.autocomplete]="autocomplete() || null"
              [readonly]="readOnly()"
              [required]="required()"
              [errorStateMatcher]="errorMatcher"
              (input)="handleInput($event)"
              (blur)="handleBlur()"
            />
          </span>
        }
        @if (hasSuffix()) {
          <span matSuffix class="suffixes" data-dsw-size="xs">
            @if (suffixIcon()) {
              <svg appIcon [name]="suffixIcon()" size="sm" class="suffix"></svg>
            }
            @if (clearVisible()) {
              <ng-container [ngTemplateOutlet]="clearButton" />
            }
            <ng-content select="[dswFieldSuffix]" />
          </span>
        }
      </mat-form-field>
    </div>
    <div class="messages" [id]="messageId()" aria-live="polite">
      @if (showsErrorLine()) {
        <div class="message error">
          @if (errorSlot(); as slot) {
            <ng-container [ngTemplateOutlet]="slot.template" />
          } @else {
            {{ error() }}
          }
        </div>
      } @else if (hintSlot(); as slot) {
        <div class="message">
          <ng-container [ngTemplateOutlet]="slot.template" />
        </div>
      } @else if (hint()) {
        <div class="message">{{ hint() }}</div>
      } @else if (subscriptSizing() === "fixed") {
        <div class="message">&nbsp;</div>
      }
    </div>
  `,
  styleUrl: "./form-field.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormFieldComponent implements ControlValueAccessor, AfterViewInit {
  /** `md` or `sm`; unset, the size a container sets (`data-dsw-size`, the top bar), else `sm`, as a button. */
  readonly size = input<`${DswFormFieldSize}` | "">("");
  /** `text` (default), `textarea` (`rows` lines of text), `select` (Material select) or `autocomplete` (input with a Material autocomplete); `options` fill the list. */
  readonly kind = input<`${DswFormFieldKind}`>(DswFormFieldKind.Text);
  /** The lines of text a `textarea` shows; five by default. */
  readonly rows = input(5, { transform: numberAttribute });
  /** The select entries (kind `select`). */
  readonly options = input<readonly DswFieldOption[]>([]);
  /** Room for the hint or error: `dynamic` (default, none while there is neither) or `fixed` (one line, always). */
  readonly subscriptSizing = input<"dynamic" | "fixed">("dynamic");
  /** The label, on its own line above the field. */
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
  /** The native input's `name`, for the browser's autofill. */
  readonly name = input("");
  /** The keyboard a touch device shows (`numeric`, `email`, …), where `type` does not say it. */
  readonly inputmode = input("");
  /** The most characters that can be typed: bind the generated limit. Angular's own validator reads it too. */
  readonly maxlength = input<number | null>(null);
  readonly required = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });

  /** Fires when the autocomplete input gains focus (open the panel with `openPanel()`). */
  readonly focused = output();
  /** Fires after the clear button resets the value. */
  readonly cleared = output();

  protected readonly hintSlot = contentChild(DswFieldHintDirective);
  protected readonly errorSlot = contentChild(DswFieldErrorDirective);
  private readonly suffixSlot = contentChild(DswFieldSuffixDirective);
  private readonly trigger = viewChild(MatAutocompleteTrigger);
  protected readonly select = viewChild(MatSelect);
  private readonly hosted =
    viewChild<MatFormFieldControl<unknown>>(MatFormFieldControl);
  private readonly nativeInput =
    viewChild<ElementRef<HTMLInputElement>>("nativeInput");
  private readonly ngControl = inject(NgControl, {
    self: true,
    optional: true,
  });
  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly autoId = `dsw-field-${++nextFieldId}`;
  private readonly formDisabled = signal(false);
  /** The form's reset count when this field was last blurred; `null` until the first blur. */
  private readonly blurredAt = signal<number | null>(null);
  private readonly injector = inject(Injector);
  private readonly cdr = inject(ChangeDetectorRef);
  /** The control's and its form's public events, folded into one state; `null` before the view inits. */
  private readonly formEvents = signal<Signal<FormEventState> | null>(null);
  private readonly formState = computed(
    () => this.formEvents()?.() ?? NO_FORM_EVENTS,
  );
  private readonly value = signal("");
  /** The field's value, for a part in the suffix slot. */
  readonly currentValue = this.value.asReadonly();
  /** Material's input needs its own control so the outline field can read error and disabled state. */
  private readonly materialControl = new FormControl("", { nonNullable: true });
  /**
   * The field's native `<input>` (kinds `text` and `autocomplete`), `null` for kinds `select` and `textarea` or before the first
   * render. Anchor an overlay or `dsw-insert-panel` to it: `<dsw-insert-panel [field]="ff.control()" ...>`.
   */
  readonly control: Signal<HTMLInputElement | null> = computed(
    () => this.nativeInput()?.nativeElement ?? null,
  );
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  protected readonly fieldId = computed(() => this.inputId() || this.autoId);
  protected readonly labelId = computed(() => `${this.fieldId()}-label`);
  protected readonly messageId = computed(() => `${this.fieldId()}-message`);
  /** The line of the hint or error, for a field that can have one. */
  protected readonly describedBy = computed(() =>
    [this.hint(), this.error(), this.hintSlot(), this.errorSlot()].some(Boolean)
      ? this.messageId()
      : "",
  );
  protected readonly isDisabled = computed(() => this.formDisabled());
  /** Neither disabled nor read-only: a part in the suffix slot may set a value. */
  readonly editable = computed(() => !this.isDisabled() && !this.readOnly());
  protected readonly clearVisible = computed(
    () => this.clearable() && this.value() !== "" && !this.isDisabled(),
  );
  protected readonly hasSuffix = computed(
    () =>
      this.suffixIcon() !== "" ||
      this.clearVisible() ||
      this.suffixSlot() !== undefined,
  );
  /** Material asks this for the error state; it mirrors the kit's dynamic error rule. */
  protected readonly errorMatcher: ErrorStateMatcher = new FieldErrorMatcher(
    () => this.showError(),
  );

  constructor() {
    inject(DswFocusZoom);
    if (this.ngControl) {
      this.ngControl.valueAccessor = this;
    }
    effect(() => {
      if (this.isDisabled()) this.materialControl.disable({ emitEvent: false });
      else this.materialControl.enable({ emitEvent: false });
    });
    // Material reads the error state through `errorMatcher` in its own check, outside this template's signal reads.
    effect(() => {
      this.formState();
      this.cdr.markForCheck();
    });
  }

  ngAfterViewInit(): void {
    const control = this.ngControl?.control;
    if (!control) return;
    const sources =
      control.root === control
        ? [control.events]
        : [control.events, control.root.events];
    this.formEvents.set(
      toSignal(merge(...sources).pipe(scan(foldFormEvent, NO_FORM_EVENTS)), {
        initialValue: NO_FORM_EVENTS,
        injector: this.injector,
      }),
    );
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
    if (
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLTextAreaElement)
    )
      return;
    this.value.set(target.value);
    this.onChange(target.value);
  }

  protected handleSelect(value: string): void {
    this.value.set(value);
    this.onChange(value);
  }

  protected handleBlur(): void {
    this.blurredAt.set(this.formState().resets);
    this.onTouched();
  }

  /** A click on the label or beside the frame acts as one on the frame; one on the hint or error does not. */
  protected handleClick(event: MouseEvent): void {
    const inMessages =
      event.target instanceof Element &&
      event.target.closest(".messages") !== null;
    if (!inMessages) this.hosted()?.onContainerClick(event);
  }

  /** Moves the focus into the field; `selectText` also selects its text, so typing replaces it. */
  focus(selectText = false): void {
    this.select()?.focus();
    const input = this.host.querySelector<
      HTMLInputElement | HTMLTextAreaElement
    >("input, textarea");
    input?.focus();
    if (selectText) input?.select();
  }

  /** Opens the autocomplete panel (kind `autocomplete`). */
  openPanel(): void {
    this.trigger()?.openPanel();
  }

  /** Sets a value chosen by a part in the suffix slot as typing does (value, form model, touched) and focuses the field. */
  pick(value: string): void {
    if (!this.editable()) return;
    this.value.set(value);
    this.materialControl.setValue(value, { emitEvent: false });
    this.onChange(value);
    this.handleBlur();
    this.focus();
  }

  /** Clears the value, notifies the form model, emits `cleared` and returns focus to the input. */
  clear(): void {
    this.value.set("");
    this.materialControl.setValue("", { emitEvent: false });
    this.handleBlur();
    this.onChange("");
    this.cleared.emit();
    this.focus();
  }

  protected invalid(): boolean {
    const control = this.ngControl;
    const form = this.formState();
    return (
      control?.invalid === true &&
      (control.touched === true ||
        this.blurredAt() === form.resets ||
        form.submitted)
    );
  }

  protected showsErrorLine(): boolean {
    return this.showError() && Boolean(this.errorSlot() ?? this.error());
  }

  protected showError(): boolean {
    return (
      this.invalid() && (this.error() !== "" || this.errorSlot() !== undefined)
    );
  }
}

export const DSW_FORM_FIELD = [
  FormFieldComponent,
  DswInputDirective,
  DswFieldSuffixDirective,
  DswFieldHintDirective,
  DswFieldErrorDirective,
] as const;
