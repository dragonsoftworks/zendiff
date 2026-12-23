// Copied from dsw-guidelines presets/angular @ v1.0.0-851-gc7c22e1; do not edit, rerun bin/preset.
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  forwardRef,
  inject,
  input,
  model,
  signal,
} from "@angular/core";
import type { ControlValueAccessor } from "@angular/forms";
import { NG_VALUE_ACCESSOR } from "@angular/forms";
import { Toolbar } from "@angular/aria/toolbar";

/**
 * The look of a kit button group.
 *
 * - `segmented` (default): Zendiff's plain segmented buttons (`.mode-btn`, `.scope-btn`): 28px high, 12px/16px 500
 *   text, 0 10px padding, selected `surface-container-high` in both themes, 4px gap before a count.
 * - `toggle`: Zendiff's `mat-button-toggle` groups (route-inbox quick filters): 28px high, 12px/16px 500 text with
 *   the label-large tracking, 0 12px padding, selected `surface` with a 1px `outline` inset in light and
 *   `surface-container-high` in dark, one normal space before a count.
 */
export enum DswButtonGroupVariant {
  Segmented = "segmented",
  Toggle = "toggle",
}

/** The group's value: one item value in single mode, an array in multiple mode, null when nothing is selected. */
export type DswButtonGroupValue = string | readonly string[] | null;

function selectionOf(
  raw: DswButtonGroupValue | undefined,
  multiple: boolean,
): readonly string[] {
  if (typeof raw === "string") return [raw];
  if (raw === null || raw === undefined) return [];
  return multiple ? raw : [];
}

/**
 * A segmented button group on Angular Aria's toolbar: roving focus, arrow keys, Home/End and typeahead come from
 * `ngToolbar` on the host; items are `button[dswButtonGroupItem]`.
 *
 *     <dsw-button-group [(value)]="scope" aria-label="Filter threads">
 *       <button dswButtonGroupItem value="active" [count]="6">Active</button>
 *       <button dswButtonGroupItem value="resolved" [count]="2">Resolved</button>
 *       <button dswButtonGroupItem value="all" [count]="8">All</button>
 *     </dsw-button-group>
 *
 * Single selection keeps one value (a click on the selected item keeps it); `multiple` keeps an array and toggles
 * items. `value` is a signal model and the group is a ControlValueAccessor (reactive forms). Items set
 * `aria-pressed`; disabled items and a disabled group keep focus but ignore activation.
 */
@Component({
  selector: "dsw-button-group",
  hostDirectives: [{ directive: Toolbar, inputs: [], outputs: [] }],
  template: `<ng-content />`,
  styleUrl: "./button-group.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => ButtonGroupComponent),
      multi: true,
    },
  ],
  host: {
    class: "dsw-button-group",
    "[attr.data-variant]": "variant()",
    "[attr.aria-disabled]": "disabledState() ? 'true' : null",
    "[attr.inert]": "disabledState() ? '' : null",
    "(focusout)": "onFocusOut($event)",
  },
})
export class ButtonGroupComponent implements ControlValueAccessor {
  /** Selected item value (single) or values (multiple); two-way bind with `[(value)]`. */
  readonly value = model<DswButtonGroupValue>(null);
  /** Multiple selection: `value` is an array and clicking an item toggles it. */
  readonly multiple = input(false, { transform: booleanAttribute });
  /** `segmented` (default) or `toggle`; see DswButtonGroupVariant. */
  readonly variant = input<`${DswButtonGroupVariant}`>(
    DswButtonGroupVariant.Segmented,
  );
  /** Disables the whole group (reactive forms also call setDisabledState). */
  readonly disabled = input(false, { transform: booleanAttribute });

  private readonly formDisabled = signal(false);
  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** True while either the `disabled` input or a form control disables the group. */
  readonly disabledState = computed(
    () => this.disabled() || this.formDisabled(),
  );

  /** The selected item values in their current order (an empty list when none are valid). */
  readonly selectedValues = computed<readonly string[]>(() =>
    selectionOf(this.value(), this.multiple()),
  );

  private onChange: (value: DswButtonGroupValue) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    // Capture listeners run before Aria's toolbar keydown and item clicks: a disabled group ignores both.
    for (const type of ["keydown", "pointerdown", "click"]) {
      this.host.addEventListener(
        type,
        (event) => {
          if (!this.disabledState()) return;
          event.preventDefault();
          event.stopImmediatePropagation();
        },
        true,
      );
    }
  }

  writeValue(value: DswButtonGroupValue | undefined): void {
    this.value.set(value ?? null);
  }

  registerOnChange(fn: (value: DswButtonGroupValue) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled.set(isDisabled);
  }

  /** Whether an item value is selected. */
  isSelected(value: string): boolean {
    return this.selectedValues().includes(value);
  }

  /** Activates one item (a click or Enter/Space on it): select/replace in single mode, toggle in multiple mode. */
  toggle(value: string): void {
    if (this.disabledState()) return;
    const current = this.selectedValues();
    if (this.multiple()) {
      const next = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value];
      this.commit(next);
      return;
    }
    if (current[0] === value) return;
    this.commit(value);
  }

  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget;
    if (next instanceof Node && this.host.contains(next)) return;
    this.onTouched();
  }

  private commit(next: DswButtonGroupValue): void {
    this.value.set(next);
    this.onChange(next);
    this.onTouched();
  }
}
