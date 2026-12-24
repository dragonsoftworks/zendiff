// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  ElementRef,
  HostAttributeToken,
  inject,
  input,
} from "@angular/core";

/** Row density: sm is --dsw-row-dense, md --dsw-row (one line), lg --dsw-row-two-line. */
export enum DswListSize {
  Sm = "sm",
  Md = "md",
  Lg = "lg",
}

/**
 * A list of rows (`dsw-list`) with `dswListItem` rows, named by `aria-label` or `aria-labelledby`. It handles no event:
 * static rows are the items of a `list`, buttons and links keep their role in a `group`. Rows to choose one of are a
 * `dsw-listbox`. `size` sets the density for the rows: `sm` dense, `md` one line, `lg` two lines.
 *
 *     <dsw-list size="lg" aria-label="Pull requests">
 *       <button dswListItem type="button" [selected]="open() === 'pr-1'">
 *         <span dswListTitle>Add idempotency keys</span>
 *         <span dswListMeta>#333 · harbor-api · Dana Developer</span>
 *         <span dswListTrailing>0m</span>
 *       </button>
 *     </dsw-list>
 *
 * Import `DSW_LIST`.
 */
@Component({
  selector: "dsw-list",
  template: `<ng-content />`,
  styleUrl: "./list.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-list",
    "[class.dsw-list-sm]": "size() === 'sm'",
    "[class.dsw-list-md]": "size() === 'md'",
    "[class.dsw-list-lg]": "size() === 'lg'",
    "[attr.role]": "role()",
  },
})
export class DswListComponent {
  /** Row density: `sm`, `md` (default) or `lg`. */
  readonly size = input<`${DswListSize}`>(DswListSize.Md);

  private readonly rows = contentChildren(DswListItemComponent, {
    descendants: true,
  });
  /** A `list` may hold only list items, and a button or link that keeps its own role is none: such rows are a `group`. */
  readonly role = computed(() =>
    this.rows().some((row) => row.isControl) ? "group" : "list",
  );
}

/**
 * One row of a `dsw-list`, used on a `<button type="button">`, `<a>` or a plain element. Project content into four slots:
 * `[dswListLeading]` (icon or avatar), `[dswListTitle]`, `[dswListMeta]` (secondary line or inline metadata) and
 * `[dswListTrailing]`. Unmarked content fills the title slot. `selected` and `active` set the visible state. Only a
 * button or a link shades under the pointer.
 */
@Component({
  selector: "[dswListItem]",
  templateUrl: "./list-row.html",
  styleUrl: "./list-row.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-list-item",
    "[class.dsw-list-item-sm]": "list.size() === 'sm'",
    "[class.dsw-list-item-md]": "list.size() === 'md'",
    "[class.dsw-list-item-lg]": "list.size() === 'lg'",
    "[class.dsw-list-item-selected]": "selected()",
    "[class.dsw-list-item-active]": "active()",
    "[class.dsw-list-item-control]": "isControl",
    "[attr.role]": "role()",
    "[attr.aria-disabled]": "disabled() ? 'true' : null",
  },
})
export class DswListItemComponent {
  protected readonly list = inject(DswListComponent);
  /** Visible selected state. */
  readonly selected = input(false, { transform: booleanAttribute });
  /** Visible current state. */
  readonly active = input(false, { transform: booleanAttribute });
  /** Faded, disabled to a screen reader, and ignores activation on a button or link. */
  readonly disabled = input(false, { transform: booleanAttribute });

  /** A row that acts when pressed: it keeps its own role, and takes the pointer and the hover shade. */
  readonly isControl = ["BUTTON", "A"].includes(
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.nodeName,
  );
  private readonly ownRole = inject(new HostAttributeToken("role"), {
    optional: true,
  });
  protected readonly role = computed(() =>
    this.isControl || this.list.role() !== "list" ? this.ownRole : "listitem",
  );

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // Registered before the template's own listeners (constructors run first), so it can stop them.
    el.addEventListener("click", (event) => {
      if (!this.disabled()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    });
  }
}

export const DSW_LIST = [DswListComponent, DswListItemComponent] as const;
