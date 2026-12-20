import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  effect,
  inject,
  signal,
} from "@angular/core";
import {
  LucidePlug,
  LucideMoon,
  LucideRefreshCw,
  LucideSettings,
  LucideSun,
} from "@lucide/angular";
import { MatButtonModule } from "@angular/material/button";
import { MatTooltipModule } from "@angular/material/tooltip";
import { RouterLink, RouterOutlet } from "@angular/router";
import { FooterStatus } from "./footer-status";
import { ShortcutHints } from "./shortcut-hints";
import { CLOCK, SyncStatus } from "./sync-status";
import { Theme } from "./theme";

/** How often the relative sync time is recomputed. */
const TICK_MS = 30_000;

/** App frame: top bar, the routed page and the footer. Pages fill the sync, status and hint slots. */
@Component({
  selector: "app-shell",
  imports: [
    LucidePlug,
    LucideMoon,
    LucideRefreshCw,
    LucideSettings,
    LucideSun,
    MatButtonModule,
    MatTooltipModule,
    RouterLink,
    RouterOutlet,
  ],
  template: `
    <header class="topbar">
      <strong class="logo" i18n="@@shell.logo">ZenDiff</strong>
      <span class="connection">
        <svg lucidePlug [size]="16"></svg>
        <span i18n="@@shell.connection">Demo connection</span>
      </span>
      <span class="spacer"></span>
      @if (sync.available()) {
        <span class="synced">{{ syncText() }}</span>
        <button
          mat-icon-button
          type="button"
          class="refresh"
          i18n-aria-label="@@shell.refresh"
          aria-label="Refresh"
          i18n-matTooltip="@@shell.refresh.tip"
          matTooltip="Refresh"
          (click)="sync.refresh()"
        >
          <svg lucideRefreshCw [size]="18"></svg>
        </button>
      }
      <button
        mat-icon-button
        type="button"
        class="theme"
        i18n-aria-label="@@shell.theme"
        aria-label="Toggle light and dark theme"
        i18n-matTooltip="@@shell.theme.tip"
        matTooltip="Toggle light and dark theme"
        (click)="theme.toggle()"
      >
        @if (theme.light()) {
          <svg lucideMoon [size]="18"></svg>
        } @else {
          <svg lucideSun [size]="18"></svg>
        }
      </button>
      <a
        mat-icon-button
        class="settings"
        routerLink="/settings"
        i18n-aria-label="@@shell.settings"
        aria-label="Settings"
        i18n-matTooltip="@@shell.settings.tip"
        matTooltip="Settings"
      >
        <svg lucideSettings [size]="18"></svg>
      </a>
    </header>
    <main><router-outlet /></main>
    <footer class="footer">
      <span class="status">{{ status.text() }}</span>
      <span class="spacer"></span>
      <span class="hints">{{ hints.hints() }}</span>
    </footer>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100vh;
      background: var(--mat-sys-surface);
      color: var(--mat-sys-on-surface);
    }
    .topbar,
    .footer {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 4px 16px;
      background: var(--app-bar-bg);
      font: var(--mat-sys-body-medium);
    }
    .topbar {
      box-shadow: 0 1px 0 var(--app-bar-top-line);
    }
    .footer {
      min-height: 24px;
      border-top: 1px solid var(--app-bar-border);
      font: var(--mat-sys-body-small);
    }
    .status {
      overflow: hidden;
      color: var(--mat-sys-on-surface-variant);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .hints,
    .connection,
    .synced {
      color: var(--mat-sys-on-surface-variant);
      white-space: nowrap;
    }
    .connection {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    button[mat-icon-button],
    a[mat-icon-button] {
      color: var(--mat-sys-on-surface-variant);
    }
    .logo {
      color: var(--mat-sys-primary);
    }
    .spacer {
      flex: 1;
    }
    main {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      overflow: auto;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  protected readonly status = inject(FooterStatus);
  protected readonly hints = inject(ShortcutHints);
  protected readonly sync = inject(SyncStatus);
  protected readonly theme = inject(Theme);
  private readonly clock = inject(CLOCK);
  private readonly locale = inject(LOCALE_ID);
  private readonly now = signal(this.clock());

  protected readonly syncText = computed(() => {
    const loadedAt = this.sync.loadedAt();
    if (loadedAt === undefined) {
      return $localize`:@@shell.sync.pending:Not synced yet`;
    }
    const minutes = Math.max(0, Math.floor((this.now() - loadedAt) / 60_000));
    if (minutes < 1) {
      return $localize`:@@shell.sync.now:Synced just now`;
    }
    const age = new Intl.RelativeTimeFormat(this.locale, {
      numeric: "always",
      style: "narrow",
    }).format(-minutes, "minute");
    return $localize`:@@shell.sync.ago:Synced ${age}:age:`;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(this.clock()), TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    // Reading the sync time again right after a reload keeps "now" fresh.
    effect(() => {
      this.sync.loadedAt();
      this.now.set(this.clock());
    });
  }
}
