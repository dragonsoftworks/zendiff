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
import { MatButtonModule } from "@angular/material/button";
import { Router, RouterLink } from "@angular/router";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { RowSkeletonComponent } from "../../../shared/ui/row-skeleton/row-skeleton.component";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { inOverlay } from "../../../shared/util/overlay";
import { AppError } from "../../../shared/util/app-error";
import type { ConnectionRow } from "../data/connections.facade";
import { ConnectionsFacade } from "../data/connections.facade";
import { IconComponent } from "../../../shared/ui/icon/icon.component";

/** Lists the saved connections; each row opens its inbox, its pencil the edit page. */
@Component({
  selector: "app-connections-page",
  imports: [
    IconComponent,
    ErrorMessageComponent,
    MatButtonModule,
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
            mat-stroked-button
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
          @for (row of rows(); track row.id) {
            <li class="row">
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
                mat-icon-button
                class="edit"
                [routerLink]="['/connections', row.id]"
                [attr.aria-label]="editLabel(row.name)"
              >
                <svg appIcon name="pencil" [size]="18"></svg>
              </a>
            </li>
          }
        </ul>
      }
      <a
        mat-stroked-button
        class="add"
        routerLink="/connections/new"
        i18n="@@connections.list.add"
        >Add connection</a
      >
    </section>
  `,
  styles: `
    :host {
      display: block;
      box-sizing: border-box;
      width: 100%;
      padding: var(--dsw-space-6) var(--dsw-space-3) 0;
    }
    .column {
      max-width: 480px;
      margin: 0 auto;
    }
    h1 {
      // The heading starts where the inbox heading does (layout frame).
      margin: calc(var(--dsw-space-3) + var(--dsw-space-1) * 0.75) 0
        var(--dsw-space-3);
      font: var(--mat-sys-headline-small);
    }
    .rows {
      margin: 0 0 16px;
      padding: 0;
      list-style: none;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 52px;
      padding: 4px 8px 4px 12px;
      border-radius: var(--mat-sys-corner-small);
    }
    .error {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
      padding: 8px 12px;
      border: 1px solid var(--dsw-danger);
      border-radius: var(--mat-sys-corner-small);
    }
    .row:hover,
    .row:focus-within {
      background: var(--mat-sys-surface-container);
    }
    .open {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 8px;
      min-width: 0;
      min-height: 44px;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .open:focus-visible {
      outline: 2px solid var(--dsw-focus);
    }
    .active {
      flex: none;
      color: var(--mat-sys-primary);
    }
    .text {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
    }
    .name {
      font: var(--mat-sys-body-large);
    }
    .detail {
      overflow: hidden;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .edit {
      opacity: 0;
      color: var(--mat-sys-on-surface-variant);
    }
    .row:hover .edit,
    .row:focus-within .edit,
    .edit:focus-visible {
      opacity: 1;
    }
    .edit:focus-visible {
      outline: 2px solid var(--dsw-focus);
    }
  `,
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
      if (!row.active) {
        await this.switcher.activate(row.id);
      }
      await this.router.navigate(["/inbox"]);
    } catch (error) {
      this.openError.set(AppError.from(error));
    }
  }

  protected editLabel(name: string): string {
    return $localize`:@@connections.list.edit:Edit ${name}:name:`;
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
