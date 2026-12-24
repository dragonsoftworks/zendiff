import { formatNumber } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ErrorHandler,
  LOCALE_ID,
  inject,
  computed,
  signal,
} from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { RowSkeletonComponent } from "../../../shared/dsw/row-skeleton/row-skeleton.component";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
import { DSW_LIST } from "../../../shared/dsw/list/list.component";
import { DSW_PAGE } from "../../../shared/dsw/page/page.component";
import { openConnectionInbox } from "../../../core/connections/open-connection";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { inOverlay } from "../../../shared/util/overlay";
import { AppError } from "../../../shared/util/app-error";
import type { ConnectionRow } from "../data/connections.facade";
import { ConnectionsFacade } from "../data/connections.facade";
import { DSW_ICON } from "../../../shared/dsw/icon/icon.component";
import { ButtonDirective } from "../../../shared/dsw/button/button";

/** Lists the saved connections; each row opens its inbox, its pencil the edit page. */
@Component({
  selector: "app-connections-page",
  imports: [
    ButtonDirective,
    ...DSW_ICON,
    ...DSW_LAYOUT,
    ...DSW_LIST,
    ...DSW_PAGE,
    ErrorMessageComponent,
    RouterLink,
    RowSkeletonComponent,
  ],
  host: { "(document:keydown.escape)": "onEscape($event)" },
  template: `
    <dsw-page [heading]="title">
      <div dswStack gap="group">
        @if (openError(); as error) {
          <app-error-message class="open-error" [error]="error" />
        }
        @if (listError(); as error) {
          <div dswStack gap="label" align="start">
            <app-error-message [error]="error" />
            <button
              dswButton="secondary"
              tone="accent"
              type="button"
              class="retry"
              (click)="retry()"
              i18n="@@connections.list.retry"
            >
              Retry
            </button>
          </div>
        } @else if (loading() && rows().length === 0) {
          <dsw-row-skeleton [count]="3" [titleWidth]="40" [metaWidth]="70" />
        } @else {
          <dsw-list
            size="lg"
            [attr.aria-label]="title"
            (keydown)="onKey($event)"
          >
            @for (row of viewRows(); track row.id) {
              <div dswCluster nowrap gap="label">
                <button
                  dswListItem
                  dswClusterFill
                  type="button"
                  class="open"
                  (click)="open(row)"
                >
                  <span dswListTitle>{{ row.name }}</span>
                  <span dswListMeta>{{ row.detail }}</span>
                  @if (row.active) {
                    <svg
                      dswListTrailing
                      appIcon
                      name="check"
                      size="md"
                      [label]="activeLabel"
                    ></svg>
                  }
                </button>
                <a
                  dswButton="quiet"
                  icon
                  class="edit"
                  [routerLink]="['/connections', row.id]"
                  [attr.aria-label]="row.editLabel"
                >
                  <svg appIcon name="pencil"></svg>
                </a>
              </div>
            }
          </dsw-list>
        }
        <div dswCluster>
          <a
            dswButton="secondary"
            tone="accent"
            class="add"
            routerLink="/connections/new"
            i18n="@@connections.list.add"
            >Add connection</a
          >
        </div>
      </div>
    </dsw-page>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionsPage {
  private readonly router = inject(Router);
  private readonly facade = inject(ConnectionsFacade);
  private readonly switcher = inject(ConnectionSwitcher);
  private readonly locale = inject(LOCALE_ID);
  private readonly errors = inject(ErrorHandler);
  protected readonly title = $localize`:@@connections.list.title:Connections`;
  protected readonly openError = signal<AppError | undefined>(undefined);
  protected readonly activeLabel = $localize`:@@connections.list.active:Active`;
  protected readonly rows = this.facade.rows;
  protected readonly viewRows = computed(() =>
    this.rows().map((row) => ({
      ...row,
      editLabel: $localize`:@@connections.list.edit:Edit ${row.name}:name:`,
    })),
  );
  protected readonly loading = this.facade.loading;
  protected readonly listError = this.facade.listError;

  constructor() {
    const hints = inject(ShortcutHints);
    hints.setHints($localize`:@@connections.list.hints:↑↓ Move · Esc Back`);
    const footer = inject(FooterStatus);
    footer.setSource(
      computed(() => {
        const count = this.rows().length;
        return count === 1
          ? $localize`:@@connections.list.count.one:1 connection`
          : $localize`:@@connections.list.count:${formatNumber(count, this.locale)}:count: connections`;
      }),
    );
    inject(DestroyRef).onDestroy(() => {
      hints.setHints(undefined);
      footer.setSource(undefined);
    });
  }

  protected retry(): void {
    this.switcher.reload();
    this.switcher.reloadProviders();
  }

  protected async open(row: ConnectionRow): Promise<void> {
    this.openError.set(undefined);
    try {
      await openConnectionInbox(this.switcher, this.router, row);
    } catch (error) {
      this.openError.set(AppError.from(error));
    }
  }

  protected onEscape(event: Event): void {
    if (event.defaultPrevented || inOverlay(event.target)) {
      return;
    }
    this.back();
  }

  protected back(): void {
    this.router
      .navigate(["/inbox"])
      .catch((error: unknown) => this.errors.handleError(error));
  }

  /** Arrow keys move focus between the open buttons of the rows. */
  protected onKey(event: KeyboardEvent): void {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }
    const host = event.currentTarget;
    if (!(host instanceof HTMLElement)) return;
    const buttons = Array.from(host.querySelectorAll<HTMLElement>(".open"));
    const active = document.activeElement;
    const at = active instanceof HTMLElement ? buttons.indexOf(active) : -1;
    const next = event.key === "ArrowDown" ? at + 1 : at - 1;
    const target = buttons[Math.min(Math.max(next, 0), buttons.length - 1)];
    event.preventDefault();
    target?.focus();
  }
}
