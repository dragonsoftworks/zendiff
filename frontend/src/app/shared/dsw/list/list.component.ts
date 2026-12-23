// Copied from dsw-guidelines presets/angular @ v1.0.0-851-gc7c22e1; do not edit, rerun bin/preset.
import { LISTBOX, Listbox, Option } from "@angular/aria/listbox";
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  untracked,
} from "@angular/core";

/** Row density (kit.md Components, "list"): sm is Zendiff's 30px file row, md its 32px nav row, lg its 52px inbox row. */
export enum DswListSize {
  Sm = "sm",
  Md = "md",
  Lg = "lg",
}

type ListboxPattern<V> = Listbox<V>["_pattern"];
type ListboxCollection<V> = Listbox<V>["_collection"];

/** The option-facing view of the listbox: options read no pattern while the list is plain. */
class OptionsListbox {
  private readonly getPattern: () => ListboxPattern<string> | undefined;
  private readonly getCollection: () => ListboxCollection<string>;

  constructor(
    getPattern: () => ListboxPattern<string> | undefined,
    getCollection: () => ListboxCollection<string>,
  ) {
    this.getPattern = getPattern;
    this.getCollection = getCollection;
  }

  get _pattern(): ListboxPattern<string> | undefined {
    return this.getPattern();
  }

  get _collection(): ListboxCollection<string> {
    return this.getCollection();
  }
}

/**
 * A list of rows (`dsw-list`) with `dswListItem` rows. Without `selectable` it is a plain `list`/`listitem`
 * structure; with `selectable` Angular Aria's listbox adds roving focus, arrow/Home/End/typeahead keys, single
 * selection in `value` and `aria-selected`/`data-active` state. `size` sets the density for the rows:
 * `sm` 30px (6px 16px 6px 14px), `md` 32px (6px 16px), `lg` 52px (4px 8px 4px 14px), matching Zendiff v1.2.0.
 *
 *     <dsw-list [selectable]="true" size="lg" [(value)]="selected">
 *       <button dswListItem value="pr-1" type="button">
 *         <span dswListTitle>Add idempotency keys</span>
 *         <span dswListMeta>#333 · harbor-api · Dana Developer</span>
 *         <span dswListTrailing>0m</span>
 *       </button>
 *     </dsw-list>
 *
 * Plain rows take `selected`/`active` inputs to show the selected/current state; selectable rows get them from the
 * listbox. Import `DSW_LIST`.
 */
@Component({
  selector: "dsw-list",
  hostDirectives: [Listbox],
  providers: [
    {
      provide: LISTBOX,
      useFactory: () => inject(DswListComponent).optionsListbox,
    },
  ],
  template: `
    <div
      class="list-items"
      role="presentation"
      (click)="guard($event)"
      (keydown)="guard($event)"
      (focusin)="guard($event)"
    >
      <ng-content />
    </div>
  `,
  styleUrl: "./list.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-list",
    "[class.dsw-list-selectable]": "selectable()",
    "[class.dsw-list-sm]": "size() === 'sm'",
    "[class.dsw-list-md]": "size() === 'md'",
    "[class.dsw-list-lg]": "size() === 'lg'",
    "[attr.role]": "selectable() ? 'listbox' : 'list'",
    "[attr.tabindex]": "selectable() ? '-1' : null",
    "[attr.aria-disabled]": "selectable() ? 'false' : null",
    "[attr.aria-readonly]": "selectable() ? 'false' : null",
    "[attr.aria-orientation]": "selectable() ? 'vertical' : null",
    "[attr.aria-multiselectable]": "selectable() ? 'false' : null",
  },
})
export class DswListComponent {
  /** Angular Aria listbox with roving focus and single selection; false is a plain list. */
  readonly selectable = input(false, { transform: booleanAttribute });
  /** The selected row value when selectable; bound with `[(value)]`. */
  readonly value = model<string | undefined>(undefined);
  /** Row density: `sm`, `md` (default) or `lg`. */
  readonly size = input<`${DswListSize}`>(DswListSize.Md);

  private readonly listbox = inject<Listbox<string>>(Listbox, { self: true });
  protected readonly optionsListbox = new OptionsListbox(
    () => (this.selectable() ? this.listbox._pattern : undefined),
    () => this.listbox._collection,
  );

  constructor() {
    // The kit's value is the source while selectable; the listbox's array form carries the same one value.
    effect(() => {
      if (!this.selectable()) return;
      const value = this.value();
      const next = value === undefined ? [] : [value];
      const current = untracked(() => this.listbox.value());
      if (current.length !== next.length || current[0] !== next[0]) {
        this.listbox.value.set(next);
      }
    });
    effect(() => {
      if (!this.selectable()) return;
      const next = this.listbox.value()[0];
      if (next !== this.value()) this.value.set(next);
    });
  }

  /** Plain lists ignore listbox keyboard/pointer events so they stay inert. */
  protected guard(event: Event): void {
    if (!this.selectable()) event.stopPropagation();
  }
}

/**
 * One row of a `dsw-list`, used on a `<button>`, `<a>` or a plain element. Project content into four slots:
 * `[dswListLeading]` (icon or avatar), `[dswListTitle]`, `[dswListMeta]` (secondary line or inline metadata) and
 * `[dswListTrailing]`. Unmarked content fills the title slot. `value` identifies a selectable row; `selected` and
 * `active` set the visible state on plain rows. In selectable mode Angular Aria's option supplies roving
 * `tabindex` (0 active, -1 others), `aria-selected` and `data-active`.
 */
@Component({
  selector: "[dswListItem]",
  hostDirectives: [
    {
      directive: Option,
      inputs: ["value", "disabled", "label"],
    },
  ],
  template: `
    <span class="leading"><ng-content select="[dswListLeading]" /></span>
    <span class="body">
      <span class="title"
        ><ng-content select="[dswListTitle]" /><ng-content
      /></span>
      <span class="meta"><ng-content select="[dswListMeta]" /></span>
    </span>
    <span class="trailing"><ng-content select="[dswListTrailing]" /></span>
  `,
  styleUrl: "./list-item.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-list-item",
    "[class.dsw-list-item-sm]": "list.size() === 'sm'",
    "[class.dsw-list-item-md]": "list.size() === 'md'",
    "[class.dsw-list-item-lg]": "list.size() === 'lg'",
    "[class.dsw-list-item-selected]": "isSelected()",
    "[class.dsw-list-item-active]": "isActive()",
    "[attr.role]": "list.selectable() ? 'option' : 'listitem'",
    "[attr.tabindex]": "list.selectable() ? (isActive() ? '0' : '-1') : null",
    "[attr.aria-selected]":
      "list.selectable() ? (isSelected() ? 'true' : 'false') : null",
    "[attr.aria-disabled]": "option.disabled() ? 'true' : null",
    "[attr.data-active]":
      "list.selectable() ? (isActive() ? 'true' : 'false') : null",
  },
})
export class DswListItemComponent {
  protected readonly list = inject(DswListComponent);
  protected readonly option = inject<Option<string>>(Option, { self: true });
  /** Visible selected state on a plain list; selectable rows follow the list value. */
  readonly selected = input(false, { transform: booleanAttribute });
  /** Visible current/active state on a plain list; selectable rows follow the listbox active item. */
  readonly active = input(false, { transform: booleanAttribute });

  protected readonly isSelected = computed(() =>
    this.list.selectable() ? this.option.selected() === true : this.selected(),
  );
  protected readonly isActive = computed(() =>
    this.list.selectable() ? this.option.active() : this.active(),
  );
}

export const DSW_LIST = [DswListComponent, DswListItemComponent] as const;
