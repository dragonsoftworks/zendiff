import { formatNumber } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  inject,
  computed,
  signal,
} from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { RowSkeletonComponent } from "../../../shared/ui/row-skeleton/row-skeleton.component";
import { openConnectionInbox } from "../../../core/connections/open-connection";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { inOverlay } from "../../../shared/util/overlay";
import { AppError } from "../../../shared/util/app-error";
import type { ConnectionRow } from "../data/connections.facade";
import { ConnectionsFacade } from "../data/connections.facade";
import { IconComponent } from "../../../shared/ui/icon/icon.component";
import { ButtonDirective } from "../../../shared/dsw/button/button";

/** Lists the saved connections; each row opens its inbox, its pencil the edit page. */
@Component({
  selector: "app-connections-page",
  imports: [
    ButtonDirective,
    IconComponent,
    ErrorMessageComponent,
    RouterLink,
    RowSkeletonComponent,
  ],
  host: { "(document:keydown.escape)": "onEscape($event)" },
  template: `
    <section class="column">
      <h1 i18n="@@connections.list.title">Connections</h1>
      @if (openError(); as error) {
        <div class="error open-error">
          <app-error-message [error]="error" />
        </div>
      }
      @if (listError(); as error) {
        <div class="error">
          <app-error-message [error]="error" />
          <button
            dswButton="secondary"
            tone="accent"
            size="md"
            type="button"
            class="retry"
            (click)="retry()"
            i18n="@@connections.list.retry"
          >
            Retry
          </button>
        </div>
      } @else if (loading() && rows().length === 0) {
        <app-row-skeleton
          class="rows"
          [count]="3"
          [rowHeight]="52"
          [titleWidth]="40"
          [metaWidth]="70"
        />
      } @else {
        <ul class="rows" role="list" (keydown)="onKey($event)">
          @for (row of viewRows(); track row.id) {
            <li class="row">
              <!-- dsw-exception: connection row action is a custom list-row button with its own layout -->
              <button type="button" class="open" (click)="open(row)">
                <span class="text">
                  <span class="name">{{ row.name }}</span>
                  <span class="detail">{{ row.detail }}</span>
                </span>
                @if (row.active) {
                  <svg
                    appIcon
                    name="check"
                    class="active"
                    [size]="16"
                    [attr.aria-label]="activeLabel"
                    role="img"
                  ></svg>
                }
              </button>
              <a
                dswButton="quiet"
                size="md"
                icon
                class="edit"
                [routerLink]="['/connections', row.id]"
                [attr.aria-label]="row.editLabel"
              >
                <svg appIcon name="pencil" [size]="18"></svg>
              </a>
            </li>
          }
        </ul>
      }
      <a
        dswButton="secondary"
        tone="accent"
        size="md"
        class="add"
        routerLink="/connections/new"
        i18n="@@connections.list.add"
        >Add connection</a
      >
    </section>
  `,
  styleUrl: "./connections.page.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionsPage {
  private readonly router = inject(Router);
  private readonly facade = inject(ConnectionsFacade);
  private readonly switcher = inject(ConnectionSwitcher);
  private readonly locale = inject(LOCALE_ID);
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
    void this.router.navigate(["/inbox"]);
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
