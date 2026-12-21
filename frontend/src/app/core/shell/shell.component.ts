import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatDividerModule } from "@angular/material/divider";
import { MatMenuModule } from "@angular/material/menu";
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterOutlet,
} from "@angular/router";
import { toSignal } from "@angular/core/rxjs-interop";
import { filter } from "rxjs";
import { ErrorMessageComponent } from "../../shared/ui/error-message.component";
import { AppError } from "../../shared/util/app-error";
import { LogoMark } from "./logo-mark.component";
import { ConnectionSwitcher } from "./connection-switcher";
import type { SwitcherItem } from "./connection-switcher";
import { FooterStatus } from "./footer-status";
import { ShortcutHints } from "./shortcut-hints";
import { SyncIndicator } from "./sync-indicator.component";
import { SyncStatus } from "./sync-status";
import { Theme } from "../theme/theme";
import { TopBar } from "./top-bar";
import { IconComponent } from "../../shared/ui/icon/icon.component";

/** App frame: top bar, the routed page and the footer. Pages fill the sync, status and hint slots. */
@Component({
  selector: "app-shell",
  imports: [
    IconComponent,
    ErrorMessageComponent,
    LogoMark,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    MatTooltipModule,
    RouterLink,
    RouterOutlet,
    SyncIndicator,
  ],
  template: `
    <header class="topbar">
      <strong class="logo">
        <svg appLogoMark></svg>
        <span i18n="@@shell.logo">ZenDiff</span>
      </strong>
      @if (!topBar.bare()) {
        @if (topBar.connection(); as name) {
          <button
            mat-button
            type="button"
            class="connection"
            disabled
            [attr.aria-label]="name"
          >
            <span class="connection-content">
              <svg appIcon name="plug" [size]="16"></svg>
              <span class="name">{{ name }}</span>
            </span>
          </button>
        } @else {
          <button
            mat-button
            type="button"
            class="connection"
            [matMenuTriggerFor]="connectionMenu"
            [attr.aria-label]="switcher.activeName() || connectionLabel"
          >
            <span class="connection-content">
              <svg appIcon name="plug" [size]="16"></svg>
              <span class="name">{{ switcher.activeName() }}</span>
              <svg
                appIcon
                name="chevron-down"
                class="chevron"
                [size]="16"
              ></svg>
            </span>
          </button>
          <mat-menu #connectionMenu="matMenu">
            @for (item of switcher.items(); track item.id) {
              <button
                mat-menu-item
                type="button"
                class="item"
                (click)="pick(item)"
              >
                <span class="check">
                  @if (item.active) {
                    <svg appIcon name="check" [size]="16"></svg>
                  }
                </span>
                <span>{{ item.name }}</span>
              </button>
            }
            <mat-divider />
            <a mat-menu-item routerLink="/connections/new" class="add">
              <span class="check"></span>
              <span i18n="@@shell.connection.add">Add connection…</span>
            </a>
            <a mat-menu-item routerLink="/connections" class="manage">
              <span class="check"></span>
              <span i18n="@@shell.connection.manage">Manage connections…</span>
            </a>
          </mat-menu>
        }
      }
      <!-- After the logo and connection, so neither moves when a page adds it. -->
      @if (topBar.back(); as back) {
        <a class="back-link dsw-fade-in" [routerLink]="back.route">
          <svg appIcon name="arrow-left" [size]="14"></svg>
          <span>{{ back.label }}</span>
          <kbd>{{ back.shortcut }}</kbd>
        </a>
      }
      <span class="spacer"></span>
      @if (!topBar.bare() && sync.available()) {
        <app-sync-indicator />
      }
      <button
        mat-icon-button
        type="button"
        class="theme"
        [attr.aria-label]="themeLabel"
        [matTooltip]="themeLabel"
        (click)="theme.toggle()"
      >
        @if (theme.light()) {
          <svg appIcon name="sun" [size]="18"></svg>
        } @else {
          <svg appIcon name="moon" [size]="18"></svg>
        }
      </button>
    </header>
    @if (switchError() ?? listError(); as error) {
      <div class="switch-error">
        <app-error-message [error]="error" />
      </div>
    }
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
      gap: var(--dsw-space-3);
      padding: var(--dsw-space-1) var(--dsw-space-3);
      background: var(--dsw-bar-bg);
      font: var(--mat-sys-body-medium);
    }
    .topbar {
      box-shadow: 0 1px 0 var(--dsw-bar-top-line);
    }
    .footer {
      min-height: 24px;
      border-top: 1px solid var(--dsw-bar-border);
      font: var(--mat-sys-body-small);
    }
    .status {
      overflow: hidden;
      color: var(--mat-sys-on-surface-variant);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .hints {
      gap: 6px;
      --mat-button-text-label-text-color: var(--mat-sys-on-surface-variant);
      white-space: nowrap;
    }
    // The Inbox's connection button and review's disabled label share the exact same box.
    // Spacing rule, used for both bar gaps: logo → plug and name → back arrow are each
    // the bar gap (--dsw-space-3) plus the button's horizontal inset. The inset is set
    // explicitly here, to the same 3 × space-1 Material already uses, so it can be read back.
    .connection {
      --mat-button-text-horizontal-padding: calc(var(--dsw-space-1) * 3);
      min-width: 0;
      white-space: nowrap;
      --mat-button-text-label-text-color: var(--mat-sys-on-surface);
      --mat-button-text-disabled-label-text-color: var(--mat-sys-on-surface);
      --mat-button-text-label-text-weight: var(--mat-sys-body-medium-weight);
      --mat-button-text-label-text-tracking: var(
        --mat-sys-body-medium-tracking
      );
    }
    // Material wraps button content in its own label, so the row is laid out here as flex
    // (no inline strut) with icons centred on the text and the chevron a clear step after the name.
    .connection-content {
      display: flex;
      align-items: center;
      gap: calc(var(--dsw-space-1) * 1.5);
      min-width: 0;
    }
    .connection .name {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .logo {
      flex: none;
    }
    .chevron {
      flex: none;
      margin-left: calc(var(--dsw-space-1) / 2);
      color: var(--mat-sys-on-surface-variant);
    }
    .check {
      display: inline-block;
      width: 16px;
      margin-right: 8px;
      vertical-align: middle;
    }
    button[mat-icon-button],
    a[mat-icon-button] {
      color: var(--mat-sys-on-surface-variant);
    }
    // The icon sits one space unit inside its button; pull the button out by that much so the icon,
    // not the button, ends at the bar's 16px edge.
    .theme {
      margin-right: calc(-1 * var(--dsw-space-1));
    }
    .logo {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: var(--mat-sys-primary);
    }
    // Left padding is the hover inset only: the negative margin cancels it, so the arrow
    // sits one bar gap plus the connection button's inset after the name (same rule as logo → plug).
    .back-link {
      display: inline-flex;
      align-items: center;
      gap: calc(var(--dsw-space-1) * 1.5);
      margin-left: calc(-1 * var(--dsw-space-1) * 1.5);
      padding: calc(var(--dsw-space-1) / 2) calc(var(--dsw-space-1) * 1.5);
      border-radius: var(--mat-sys-corner-small);
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
      text-decoration: none;
      white-space: nowrap;

      &:hover {
        background: var(--dsw-row-hover);
        color: var(--mat-sys-on-surface);
      }

      &:focus-visible {
        outline: 2px solid var(--dsw-focus);
        outline-offset: 1px;
      }

      kbd {
        display: inline-flex;
        align-items: center;
        padding: 0 var(--dsw-space-1);
        border: 1px solid var(--mat-sys-outline);
        border-radius: var(--mat-sys-corner-small);
        color: var(--mat-sys-on-surface-variant);
        font: var(--mat-sys-label-small);
      }
    }
    .spacer {
      flex: 1;
    }
    .switch-error {
      padding: 4px 16px;
      border-bottom: 1px solid var(--dsw-danger);
      font: var(--mat-sys-body-small);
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
  protected readonly topBar = inject(TopBar);
  protected readonly switcher = inject(ConnectionSwitcher);
  private readonly router = inject(Router);
  private readonly navigation = toSignal(
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)),
  );
  // The connections page shows the list error itself, with a retry.
  protected readonly listError = computed(() =>
    this.navigation()?.urlAfterRedirects.split(/[?#]/)[0] === "/connections"
      ? undefined
      : this.switcher.error(),
  );
  protected readonly switchError = signal<AppError | undefined>(undefined);
  protected readonly themeLabel = $localize`:@@shell.theme:Switch theme`;
  protected readonly connectionLabel = $localize`:@@shell.connection.menu:Connections`;

  constructor() {
    // A reload of the connections (add, edit, remove) makes an earlier switch failure stale.
    // Leaving the page makes an earlier switch failure stale too.
    effect(() => {
      this.navigation();
      untracked(() => this.switchError.set(undefined));
    });
    effect(() => {
      this.switcher.revision();
      untracked(() => this.switchError.set(undefined));
    });
  }

  protected async pick(item: SwitcherItem): Promise<void> {
    this.switchError.set(undefined);
    try {
      if (!item.active) {
        await this.switcher.activate(item.id);
      }
      await this.router.navigate(["/inbox"]);
    } catch (error) {
      this.switchError.set(AppError.from(error));
    }
  }
}
