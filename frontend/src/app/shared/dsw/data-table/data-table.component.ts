// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
import { CdkTableModule } from "@angular/cdk/table";
import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  booleanAttribute,
  computed,
  contentChild,
  contentChildren,
  inject,
  input,
  isDevMode,
  model,
  output,
} from "@angular/core";
import { MatCheckboxModule } from "@angular/material/checkbox";
import { ButtonDirective } from "../button/button";
import { EmptyStateComponent } from "../empty-state/empty-state.component";
import { ErrorMessageComponent } from "../error-message/error-message.component";
import { IconComponent } from "../icon/icon.component";
import {
  OverlapDirective,
  OverlapTopDirective,
  StickyDirective,
} from "../layout/layout";
import { DSW_MENU } from "../menu/menu.component";
import { PagerComponent } from "../pager/pager.component";
import {
  DSW_ROW_HEIGHT,
  DswRowDensity,
  RowSkeletonComponent,
} from "../row-skeleton/row-skeleton.component";
import { SlowProgressComponent } from "../slow-progress/slow-progress.component";
import type { DswIconName } from "../icon/icons";

/** The one sorted column and its direction; `null` is the server's own order. */
export interface DswTableSort {
  readonly column: string;
  readonly direction: "asc" | "desc";
}

/** Declares a column: `<ng-template dswColumn="name" header="Name" sortable let-row>{{ row.name }}</ng-template>`. */
@Directive({ selector: "ng-template[dswColumn]" })
export class DswColumnDirective {
  /** The column id; the value `sort` reports. */
  readonly id = input.required<string>({ alias: "dswColumn" });
  /** The header text, already in the user's language. */
  readonly header = input.required<string>();
  /** Whether the header is a sort button. */
  readonly sortable = input(false, { transform: booleanAttribute });
  /** Cell alignment: `end` for numbers. */
  readonly align = input<"start" | "end">("start");
  readonly template = inject<TemplateRef<{ $implicit: unknown }>>(TemplateRef);
}

/**
 * Row actions: the template holds a `<dsw-menu>` and gets the row. The table adds the trailing "more" button.
 *
 *     <ng-template dswRowActions let-row><dsw-menu size="sm">…</dsw-menu></ng-template>
 */
@Directive({ selector: "ng-template[dswRowActions]" })
export class DswRowActionsDirective {
  readonly template = inject<TemplateRef<{ $implicit: unknown }>>(TemplateRef);
}

const SELECT_COLUMN = "dsw-select";
const ACTIONS_COLUMN = "dsw-actions";

/**
 * Server-driven data table on Angular CDK table: the table never sorts or pages `rows`, it reports requests through
 * `[(sort)]` (one column, ascending, descending, none), `[(page)]` and `[(selected)]` (row ids; the header checkbox
 * selects the page). Columns are templates (`dswColumn`), the trailing menu is `dswRowActions`, the header sticks,
 * `loading` without rows draws a row skeleton, with rows a `dsw-slow-progress` over them. No rows draws the empty state:
 * the content is its text, an element with `dswEmptyStateAction` its action. `error` stands over the rows, or in place of
 * the skeleton and the empty state, with a button that fires `retry` and is busy while `loading`. Unless `wide`, a
 * table narrower than 30rem stacks each row: the first column is its title, every other cell a labelled line under it,
 * and the header row is a bar of select-all and the sortable headers. The table takes its width from its parent.
 *
 *     <dsw-data-table label="People" [rows]="rows()" [rowLabel]="nameOf" [pages]="pages()" [(sort)]="sort"
 *       [(page)]="page" [(selected)]="ids" selectable [loading]="loading()" [error]="error()" (retry)="reload()">
 *       <ng-template dswColumn="name" header="Name" sortable let-row>{{ row.name }}</ng-template>
 *       Nobody matches this filter.
 *       <button dswEmptyStateAction dswButton="secondary" type="button">Clear the filter</button>
 *     </dsw-data-table>
 */
@Component({
  selector: "dsw-data-table",
  imports: [
    CdkTableModule,
    NgTemplateOutlet,
    MatCheckboxModule,
    ButtonDirective,
    IconComponent,
    EmptyStateComponent,
    ErrorMessageComponent,
    OverlapDirective,
    OverlapTopDirective,
    StickyDirective,
    RowSkeletonComponent,
    SlowProgressComponent,
    PagerComponent,
    DSW_MENU,
  ],
  template: `
    <dsw-error-message
      class="error"
      [message]="error()"
      action="retry"
      inline
      [busy]="loading()"
      (actioned)="retry.emit()"
    />
    <div dswOverlap>
      <div class="scroll" [attr.aria-busy]="loading() ? 'true' : null">
        <table
          cdk-table
          class="table"
          [attr.aria-label]="label()"
          [dataSource]="view()"
          [trackBy]="trackRow"
          [style.--_table-row]="rowHeight()"
        >
          @if (selectable()) {
            <ng-container [cdkColumnDef]="selectColumn">
              <th cdk-header-cell *cdkHeaderCellDef class="cell select">
                <mat-checkbox
                  class="select-all"
                  [checked]="allSelected()"
                  [indeterminate]="someSelected()"
                  [disabled]="!rows().length"
                  i18n-aria-label="@@dsw.data-table.select-all"
                  aria-label="Select all on this page"
                  (change)="toggleAll()"
                />
              </th>
              <td cdk-cell *cdkCellDef="let vm" class="cell select">
                <mat-checkbox
                  class="select-row"
                  [checked]="vm.selected"
                  [aria-label]="vm.selectLabel"
                  (change)="toggle(vm.row)"
                />
              </td>
            </ng-container>
          }
          @for (head of headers(); track head.column.id(); let first = $first) {
            <ng-container [cdkColumnDef]="head.column.id()">
              <th
                cdk-header-cell
                *cdkHeaderCellDef
                class="cell"
                [class.plain]="!head.column.sortable()"
                [class.end]="head.column.align() === 'end'"
                [attr.aria-sort]="head.ariaSort"
              >
                @if (head.column.sortable()) {
                  <button
                    dswButton="quiet"
                    size="xs"
                    [flush]="head.column.align()"
                    type="button"
                    class="sort"
                    (click)="toggleSort(head.column.id())"
                  >
                    {{ head.column.header() }}
                    @if (head.icon; as icon) {
                      <svg appIcon [name]="icon" size="xs"></svg>
                    }
                  </button>
                } @else {
                  {{ head.column.header() }}
                }
              </th>
              <td
                cdk-cell
                *cdkCellDef="let vm"
                class="cell"
                [class.title]="first"
                [class.end]="head.column.align() === 'end'"
              >
                @if (!first) {
                  <!-- The column header already names the cell to a screen reader; this is the sighted label of a stacked row. -->
                  <span class="column-label" aria-hidden="true">{{
                    head.column.header()
                  }}</span>
                }
                <div class="value">
                  <ng-container
                    [ngTemplateOutlet]="head.column.template"
                    [ngTemplateOutletContext]="{ $implicit: vm.row }"
                  />
                </div>
              </td>
            </ng-container>
          }
          @if (actions(); as menu) {
            <ng-container [cdkColumnDef]="actionsColumn">
              <th
                cdk-header-cell
                *cdkHeaderCellDef
                class="cell actions plain"
              ></th>
              <td cdk-cell *cdkCellDef="let vm" class="cell actions">
                <button
                  dswButton="quiet"
                  icon
                  size="xs"
                  type="button"
                  class="more"
                  [attr.aria-label]="vm.actionsLabel"
                  [dswMenuTriggerFor]="menu.template"
                  [dswMenuTriggerData]="{ $implicit: vm.row }"
                >
                  <svg appIcon name="ellipsis-vertical"></svg>
                </button>
              </td>
            </ng-container>
          }
          <tr
            cdk-header-row
            *cdkHeaderRowDef="displayed(); sticky: true"
            dswSticky
            class="header-row"
          ></tr>
          <tr
            cdk-row
            *cdkRowDef="let vm; columns: displayed()"
            class="row"
            [class.selected]="vm.selected"
          ></tr>
        </table>
        @if (!rows().length && !error()) {
          @if (loading()) {
            <dsw-row-skeleton [count]="skeletonRows()" [density]="density()" />
          } @else {
            <dsw-empty-state
              class="empty"
              [icon]="emptyIcon()"
              [heading]="emptyTitle()"
              ><ng-content /><ng-content
                select="[dswEmptyStateAction]"
                ngProjectAs="[dswEmptyStateAction]"
            /></dsw-empty-state>
          }
        }
      </div>
      <dsw-slow-progress dswOverlapTop [loading]="refreshing()" />
    </div>
    @if (pages() > 1) {
      <footer class="footer">
        <dsw-pager [(page)]="page" [total]="pages()" [label]="pagerLabel()" />
      </footer>
    }
  `,
  styleUrl: "./data-table.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    "[class.is-text]": "!selectable() && !actions()",
    "[class.is-wide]": "wide()",
  },
})
export class DataTableComponent<T> {
  /** The accessible name of the table, already in the user's language. */
  readonly label = input.required<string>();
  /** The current page of rows, in the server's order. */
  readonly rows = input.required<readonly T[]>();
  /** The row's id for selection and tracking; default reads `id`. An empty or repeated one throws in dev mode. */
  readonly rowId = input<(row: T) => string>(defaultRowId);
  /** What a row is called, such as its title: names its checkbox ("Select Ada") and its menu ("Actions for Ada"). */
  readonly rowLabel = input<(row: T) => string>();
  /** The sorted column; `null` is no sort. Controlled: the app sorts on the server. */
  readonly sort = model<DswTableSort | null>(null);
  /** The current page, one-based. */
  readonly page = model(1);
  /** How many pages the server has. */
  readonly pages = input(1);
  /** Accessible name of the pager. */
  readonly pagerLabel = input<string>();
  /** Selected row ids. */
  readonly selected = model<readonly string[]>([]);
  /** Adds the checkbox column. */
  readonly selectable = input(false, { transform: booleanAttribute });
  /** A request is running: no rows draw a skeleton, rows stay under a slow-progress bar and the table is `aria-busy`. */
  readonly loading = input(false, { transform: booleanAttribute });
  /** Why the last request failed, already in the user's language; keep it while a retry loads. */
  readonly error = input<string>();
  /** The user asked to load again after an error. */
  readonly retry = output();
  /** Row height: dense 28, row 32, two-line 44; on touch 44, unless the rows are text alone. */
  readonly density = input<`${DswRowDensity}`>(DswRowDensity.Row);
  /** A wide table: its cells stay on one line and the table scrolls sideways; default wraps cells to fit. */
  readonly wide = input(false, { transform: booleanAttribute });
  /** Skeleton rows while loading without rows. */
  readonly skeletonRows = input(5);
  /** Empty state icon and heading; the content is its text. */
  readonly emptyIcon = input<DswIconName>();
  readonly emptyTitle = input<string>();

  protected readonly selectColumn = SELECT_COLUMN;
  protected readonly actionsColumn = ACTIONS_COLUMN;
  protected readonly columns = contentChildren(DswColumnDirective);
  protected readonly actions = contentChild(DswRowActionsDirective);

  protected readonly displayed = computed(() => [
    ...(this.selectable() ? [SELECT_COLUMN] : []),
    ...this.columns().map((column) => column.id()),
    ...(this.actions() ? [ACTIONS_COLUMN] : []),
  ]);

  protected readonly rowHeight = computed(() => DSW_ROW_HEIGHT[this.density()]);

  protected readonly refreshing = computed(
    () => this.loading() && this.rows().length > 0,
  );

  private readonly ids = computed(() => {
    const ids = this.rows().map(this.rowId());
    if (isDevMode()) checkRowIds(ids);
    return ids;
  });
  protected readonly allSelected = computed(() => {
    const selected = new Set(this.selected());
    return this.ids().length > 0 && this.ids().every((id) => selected.has(id));
  });
  protected readonly someSelected = computed(() => {
    const selected = new Set(this.selected());
    return !this.allSelected() && this.ids().some((id) => selected.has(id));
  });

  protected readonly view = computed(() => {
    const selected = new Set(this.selected());
    const ids = this.ids();
    const nameOf = this.rowLabel();
    return this.rows().map((row, index) => ({
      row,
      selected: selected.has(ids[index] ?? ""),
      ...rowNames(nameOf?.(row)),
    }));
  });

  protected readonly headers = computed(() => {
    const current = this.sort();
    return this.columns().map((column) => {
      const sorted = current?.column === column.id() ? current : null;
      return {
        column,
        ariaSort: ariaSortOf(column.sortable(), sorted),
        icon: sorted ? SORT_ICON[sorted.direction] : null,
      };
    });
  });

  protected readonly trackRow = (_: number, vm: { readonly row: T }): string =>
    this.rowId()(vm.row);

  private isSelected(row: T): boolean {
    return this.selected().includes(this.rowId()(row));
  }

  protected toggle(row: T): void {
    const id = this.rowId()(row);
    this.selected.set(
      this.isSelected(row)
        ? this.selected().filter((other) => other !== id)
        : [...this.selected(), id],
    );
  }

  protected toggleAll(): void {
    const page = new Set(this.ids());
    const rest = this.selected().filter((id) => !page.has(id));
    this.selected.set(this.allSelected() ? rest : [...rest, ...this.ids()]);
  }

  protected toggleSort(column: string): void {
    const current = this.sort();
    if (current?.column === column) {
      this.sort.set(
        current.direction === "asc" ? { column, direction: "desc" } : null,
      );
    } else {
      this.sort.set({ column, direction: "asc" });
    }
  }
}

/** Reads `id` from an object row; rows without one need their own `rowId`. */
function defaultRowId(row: unknown): string {
  return typeof row === "object" && row !== null && "id" in row
    ? String(row.id)
    : "";
}

/** Rows are tracked and selected by id: two rows with one id, or none, would be one row to the table. */
function checkRowIds(ids: readonly string[]): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (id === "" || seen.has(id)) {
      throw new Error(
        `dsw-data-table: ${id === "" ? "an empty row id" : `the row id "${id}" is repeated`}; give each row its own id through rowId`,
      );
    }
    seen.add(id);
  }
}

/** The names of a row's checkbox and menu, by the row's own name where the app gives one. */
function rowNames(name: string | undefined): {
  readonly selectLabel: string;
  readonly actionsLabel: string;
} {
  return name
    ? {
        selectLabel: $localize`:@@dsw.data-table.select-named:Select ${name}:name:`,
        actionsLabel: $localize`:@@dsw.data-table.actions-named:Actions for ${name}:name:`,
      }
    : {
        selectLabel: $localize`:@@dsw.data-table.select-row:Select row`,
        actionsLabel: $localize`:@@dsw.data-table.actions:Row actions`,
      };
}

const SORT_ICON = { asc: "chevron-up", desc: "chevron-down" } as const;

function ariaSortOf(
  sortable: boolean,
  sorted: DswTableSort | null,
): string | null {
  if (!sortable) return null;
  if (!sorted) return "none";
  return sorted.direction === "asc" ? "ascending" : "descending";
}

/** Everything a template imports to use the table. */
export const DSW_DATA_TABLE = [
  DataTableComponent,
  DswColumnDirective,
  DswRowActionsDirective,
] as const;
