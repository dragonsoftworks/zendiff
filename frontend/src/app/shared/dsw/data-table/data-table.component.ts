// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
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
  model,
} from "@angular/core";
import { MatCheckboxModule } from "@angular/material/checkbox";
import { ButtonDirective } from "../button/button";
import { EmptyStateComponent } from "../empty-state/empty-state.component";
import { IconComponent } from "../icon/icon.component";
import { DSW_MENU } from "../menu/menu.component";
import { PagerComponent } from "../pager/pager.component";
import {
  DSW_ROW_HEIGHT,
  DswRowDensity,
  RowSkeletonComponent,
} from "../row-skeleton/row-skeleton.component";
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
 * `loading` without rows draws a row skeleton and no rows draws the empty state (the content is its text).
 *
 *     <dsw-data-table [rows]="rows()" [pages]="pages()" [(sort)]="sort" [(page)]="page" [(selected)]="ids" selectable>
 *       <ng-template dswColumn="name" header="Name" sortable let-row>{{ row.name }}</ng-template>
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
    RowSkeletonComponent,
    PagerComponent,
    DSW_MENU,
  ],
  template: `
    <div class="scroll" [attr.aria-busy]="loading() ? 'true' : null">
      <table
        cdk-table
        class="table"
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
                i18n-aria-label="@@dsw.data-table.select-row"
                aria-label="Select row"
                (change)="toggle(vm.row)"
              />
            </td>
          </ng-container>
        }
        @for (head of headers(); track head.column.id()) {
          <ng-container [cdkColumnDef]="head.column.id()">
            <th
              cdk-header-cell
              *cdkHeaderCellDef
              class="cell"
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
              [class.end]="head.column.align() === 'end'"
            >
              <ng-container
                [ngTemplateOutlet]="head.column.template"
                [ngTemplateOutletContext]="{ $implicit: vm.row }"
              />
            </td>
          </ng-container>
        }
        @if (actions(); as menu) {
          <ng-container [cdkColumnDef]="actionsColumn">
            <th cdk-header-cell *cdkHeaderCellDef class="cell actions"></th>
            <td cdk-cell *cdkCellDef="let vm" class="cell actions">
              <button
                dswButton="quiet"
                icon
                size="xs"
                type="button"
                class="more"
                i18n-aria-label="@@dsw.data-table.actions"
                aria-label="Row actions"
                [dswMenuTriggerFor]="menu.template"
                [dswMenuTriggerData]="{ $implicit: vm.row }"
              >
                <svg appIcon name="ellipsis-vertical"></svg>
              </button>
            </td>
          </ng-container>
        }
        <tr cdk-header-row *cdkHeaderRowDef="displayed(); sticky: true"></tr>
        <tr
          cdk-row
          *cdkRowDef="let vm; columns: displayed()"
          class="row"
          [class.selected]="vm.selected"
        ></tr>
      </table>
      @if (loading() && !rows().length) {
        <dsw-row-skeleton [count]="skeletonRows()" [density]="density()" />
      } @else if (!rows().length) {
        <dsw-empty-state
          class="empty"
          [icon]="emptyIcon()"
          [title]="emptyTitle()"
          ><ng-content
        /></dsw-empty-state>
      }
    </div>
    @if (pages() > 1) {
      <footer class="footer">
        <dsw-pager [(page)]="page" [total]="pages()" [label]="pagerLabel()" />
      </footer>
    }
  `,
  styleUrl: "./data-table.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataTableComponent<T> {
  /** The current page of rows, in the server's order. */
  readonly rows = input.required<readonly T[]>();
  /** The row's id for selection and tracking; default reads `id`. */
  readonly rowId = input<(row: T) => string>(defaultRowId);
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
  /** A request is running: no rows draw a skeleton, rows stay and the table is `aria-busy`. */
  readonly loading = input(false, { transform: booleanAttribute });
  /** Row height: dense 32, row 36, two-line 52. */
  readonly density = input<`${DswRowDensity}`>(DswRowDensity.Row);
  /** Skeleton rows while loading without rows. */
  readonly skeletonRows = input(5);
  /** Empty state icon and title; the content is its text. */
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

  private readonly ids = computed(() => this.rows().map(this.rowId()));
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
    return this.rows().map((row) => ({
      row,
      selected: selected.has(this.rowId()(row)),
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
