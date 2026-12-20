import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  computed,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { Router, RouterLink } from "@angular/router";
import { LucidePencil } from "@lucide/angular";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { ConnectionsFacade } from "../data/connections.facade";

/** Lists the saved connections; each row opens its edit page. */
@Component({
  selector: "app-connections-page",
  imports: [LucidePencil, MatButtonModule, RouterLink],
  host: { "(document:keydown.escape)": "back()" },
  template: `
    <section class="column">
      <h1 i18n="@@connections.list.title">Connections</h1>
      <ul class="rows" role="list" (keydown)="onKey($event)">
        @for (row of rows(); track row.id) {
          <li class="row">
            <span class="text">
              <span class="name">{{ row.name }}</span>
              <span class="detail">{{ row.detail }}</span>
            </span>
            <a
              mat-icon-button
              class="edit"
              [routerLink]="['/connections', row.id]"
              i18n-aria-label="@@connections.list.edit"
              aria-label="Edit"
            >
              <svg lucidePencil [size]="18"></svg>
            </a>
          </li>
        }
      </ul>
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
      width: 100%;
      max-width: 480px;
      margin: 0 auto;
      padding-top: 48px;
    }
    h1 {
      margin: 0 0 16px;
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
      border-radius: 8px;
    }
    .row:hover,
    .row:focus-within {
      background: var(--mat-sys-surface-container);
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
      outline: 2px solid var(--app-focus);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionsPage {
  private readonly router = inject(Router);
  protected readonly rows = inject(ConnectionsFacade).rows;

  constructor() {
    const hints = inject(ShortcutHints);
    hints.setHints($localize`:@@connections.list.hints:↑↓ Move · Esc Back`);
    const footer = inject(FooterStatus);
    footer.setSource(
      computed(() => {
        const count = this.rows().length;
        return count === 1
          ? $localize`:@@connections.list.count.one:1 connection`
          : $localize`:@@connections.list.count:${count}:count: connections`;
      }),
    );
    inject(DestroyRef).onDestroy(() => {
      hints.setHints(undefined);
      footer.setSource(undefined);
    });
  }

  protected back(): void {
    void this.router.navigate(["/review"]);
  }

  /** Arrow keys move focus between the edit buttons of the rows. */
  protected onKey(event: KeyboardEvent): void {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }
    const buttons = Array.from(
      (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
        ".edit",
      ),
    );
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "ArrowDown" ? at + 1 : at - 1;
    const target = buttons[Math.min(Math.max(next, 0), buttons.length - 1)];
    event.preventDefault();
    target?.focus();
  }
}
