// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Listbox, Option } from "@angular/aria/listbox";
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
} from "@angular/core";
import { DswListSize } from "../list/list.component";

/**
 * Rows to choose one of (`dsw-listbox`) with `dswOption` rows, named by `aria-label` or `aria-labelledby`: the rows of
 * `dsw-list` on Angular Aria's listbox. One tab stop; arrows, Home, End, typeahead and a click move focus and select the
 * row in `value`. `size` sets the density for the rows, as in `dsw-list`.
 *
 *     <dsw-listbox [(value)]="file" aria-label="Changed files">
 *       <div dswOption value="record">
 *         <span dswListTitle>IdempotencyRecord.java</span>
 *         <span dswListTrailing>2</span>
 *       </div>
 *     </dsw-listbox>
 *
 * Import `DSW_LISTBOX`.
 */
@Component({
  selector: "dsw-listbox",
  hostDirectives: [Listbox],
  template: `<ng-content />`,
  styleUrl: "../list/list.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "dsw-listbox" },
})
export class DswListboxComponent {
  /** The value of the selected row; two-way. Unset, it becomes the first row's. */
  readonly value = model<string | undefined>(undefined);
  /** Row density: `sm`, `md` (default) or `lg`. */
  readonly size = input<`${DswListSize}`>(DswListSize.Md);

  constructor() {
    // Aria keeps a list of values; this one holds at most one.
    const listbox = inject<Listbox<string>>(Listbox, { self: true });
    effect(() => {
      const value = this.value();
      listbox.value.set(value === undefined ? [] : [value]);
    });
    effect(() => {
      this.value.set(listbox.value()[0]);
    });
  }
}

/**
 * One row of a `dsw-listbox`, on a plain element, with the slots of `dswListItem`. `value` identifies it, `label` is its
 * typeahead text, and a `disabled` row takes focus but not the selection.
 */
@Component({
  selector: "[dswOption]",
  hostDirectives: [
    { directive: Option, inputs: ["value", "disabled", "label"] },
  ],
  templateUrl: "../list/list-row.html",
  styleUrl: "../list/list-row.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-list-item dsw-list-item-control",
    "[class.dsw-list-item-sm]": "listbox.size() === 'sm'",
    "[class.dsw-list-item-md]": "listbox.size() === 'md'",
    "[class.dsw-list-item-lg]": "listbox.size() === 'lg'",
    "[class.dsw-list-item-selected]": "option.selected()",
  },
})
export class DswOptionComponent {
  protected readonly listbox = inject(DswListboxComponent);
  protected readonly option = inject<Option<string>>(Option, { self: true });
}

export const DSW_LISTBOX = [DswListboxComponent, DswOptionComponent] as const;
