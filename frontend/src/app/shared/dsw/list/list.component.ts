// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-251-g2c05d727; rerun bin/preset.
import { FocusKeyManager, type FocusableOption } from "@angular/cdk/a11y";
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  contentChildren,
  DestroyRef,
  Directive,
  ElementRef,
  HostAttributeToken,
  inject,
  Injector,
  input,
  signal,
} from "@angular/core";

/** What the arrow keys start from: a row that acts, or a row's action. */
const ARROW_FROM = ".dsw-list-item-control, [dswListAction]";
const ARROWS = new Set(["ArrowUp", "ArrowDown", "Home", "End"]);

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
 * `arrowKeys` makes the rows that act one tab stop: Up, Down, Home and End move between them, from a row or from its
 * action, and Tab goes on to that row's actions and then out of the list. It starts at the selected or current row.
 * It moves between rendered rows, so a virtual list keeps its own keys.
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
    "(keydown)": "onKeydown($event)",
  },
})
export class DswListComponent {
  /** Row density: `sm`, `md` (default) or `lg`. */
  readonly size = input<`${DswListSize}`>(DswListSize.Md);
  /** Arrow keys between the rows that act, which then share one tab stop. */
  readonly arrowKeys = input(false, { transform: booleanAttribute });

  private readonly rows = contentChildren(DswListItemComponent, {
    descendants: true,
  });
  /** A `list` may hold only list items, and a button or link that keeps its own role is none: such rows are a `group`. */
  readonly role = computed(() =>
    this.rows().some((row) => row.isControl) ? "group" : "list",
  );

  private readonly controls = computed(() =>
    this.rows().filter((row) => row.isControl),
  );
  private readonly focused = signal<DswListItemComponent | undefined>(
    undefined,
  );
  /** The row that Tab reaches when `arrowKeys` is set. */
  readonly tabStop = computed((): DswListItemComponent | undefined => {
    const rows = this.controls();
    const last = this.focused();
    if (last && rows.includes(last)) return last;
    return rows.find((row) => row.selected() || row.active()) ?? rows[0];
  });
  private readonly keys = new FocusKeyManager<FocusableOption>(
    computed(() => this.controls().map((row) => row.focusable)),
    inject(Injector),
  ).withHomeAndEnd();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.keys.destroy();
    });
  }

  /** Focus entered a row or its action: the arrows go on from there. */
  rowFocused(row: DswListItemComponent): void {
    if (!row.isControl) return;
    this.focused.set(row);
    this.keys.updateActiveItem(row.focusable);
  }

  protected onKeydown(event: KeyboardEvent): void {
    // A trigger among the actions may have taken the key already, to open its menu.
    if (!this.arrowKeys() || event.defaultPrevented || !ARROWS.has(event.key)) {
      return;
    }
    const { target } = event;
    if (!(target instanceof Element) || !target.closest(ARROW_FROM)) return;
    this.keys.onKeydown(event);
  }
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
    draggable: "false",
    "[class.dsw-list-item-sm]": "list.size() === 'sm'",
    "[class.dsw-list-item-md]": "list.size() === 'md'",
    "[class.dsw-list-item-lg]": "list.size() === 'lg'",
    "[class.dsw-list-item-selected]": "selected()",
    "[class.dsw-list-item-active]": "active()",
    "[class.dsw-list-item-control]": "isControl",
    "[class.dsw-list-item-in-row]": "row !== null",
    "[attr.role]": "role()",
    "[attr.aria-disabled]": "disabled() ? 'true' : null",
    "[attr.tabindex]": "tabindex()",
    "(focusin)": "list.rowFocused(this)",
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

  private readonly element =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** A row that acts when pressed: it keeps its own role, and takes the pointer and the hover shade. */
  readonly isControl = ["BUTTON", "A"].includes(this.element.nodeName);
  /** The row as the list's key manager moves to it. */
  readonly focusable: FocusableOption = {
    focus: () => {
      this.element.focus();
    },
  };
  private readonly ownTabindex = inject(new HostAttributeToken("tabindex"), {
    optional: true,
  });
  protected readonly tabindex = computed((): number | string | null => {
    if (!this.list.arrowKeys() || !this.isControl) return this.ownTabindex;
    return this.list.tabStop() === this ? 0 : -1;
  });
  private readonly ownRole = inject(new HostAttributeToken("role"), {
    optional: true,
  });
  /** The `dswListRow` round this row, which then is the list item. */
  protected readonly row: DswListRowComponent | null = inject(
    DswListRowComponent,
    { optional: true },
  );
  protected readonly role = computed(() =>
    this.row || this.isControl || this.list.role() !== "list"
      ? this.ownRole
      : "listitem",
  );

  constructor() {
    // Registered before the template's own listeners (constructors run first), so it can stop them.
    this.element.addEventListener("click", (event) => {
      if (!this.disabled()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    });
  }
}

/**
 * A row with a second action: `dswListRow` on an element round one `dswListItem` and the `[dswListAction]` controls,
 * which stand at the row's end, never inside the row's own button or link. The hover shade, the selected and current
 * tint and the line under an `lg` row cover both. A `dswButton` there is `xs`. Name an action after its row.
 *
 *     <div dswListRow>
 *       <a dswListItem routerLink="/sites/1"><span dswListTitle>Website</span></a>
 *       <button type="button" dswButton="quiet" icon dswListAction aria-label="Remove Website">
 *         <svg appIcon name="trash-2"></svg>
 *       </button>
 *     </div>
 */
@Component({
  selector: "[dswListRow]",
  template: `<ng-content />
    <span class="actions" data-dsw-size="xs"
      ><ng-content select="[dswListAction]"
    /></span>`,
  styleUrl: "./list-action-row.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-list-row",
    "[class.dsw-list-row-lg]": "list.size() === 'lg'",
    "[class.dsw-list-row-control]": "item()?.isControl && !item()?.disabled()",
    "[class.dsw-list-row-selected]": "item()?.selected()",
    "[class.dsw-list-row-active]": "item()?.active()",
    "[attr.role]": "list.role() === 'list' ? 'listitem' : null",
    "(focusin)": "onFocus()",
  },
})
export class DswListRowComponent {
  protected readonly list = inject(DswListComponent);
  readonly item = contentChild(DswListItemComponent);

  protected onFocus(): void {
    const item = this.item();
    if (item) this.list.rowFocused(item);
  }
}

/** A row's second action. With `arrowKeys` it is a tab stop only while its row is. */
@Directive({
  selector: "[dswListAction]",
  host: { "[attr.tabindex]": "tabindex()" },
})
export class DswListActionDirective {
  private readonly list = inject(DswListComponent);
  private readonly row = inject(DswListRowComponent);
  private readonly ownTabindex = inject(new HostAttributeToken("tabindex"), {
    optional: true,
  });
  protected readonly tabindex = computed((): number | string | null => {
    const item = this.row.item();
    if (!this.list.arrowKeys() || !item?.isControl) return this.ownTabindex;
    return this.list.tabStop() === item ? 0 : -1;
  });
}

export const DSW_LIST = [
  DswListComponent,
  DswListItemComponent,
  DswListRowComponent,
  DswListActionDirective,
] as const;
