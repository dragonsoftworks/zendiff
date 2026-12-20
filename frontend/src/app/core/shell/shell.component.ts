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
import { ConnectionSwitcher } from "./connection-switcher";
import type { SwitcherItem } from "./connection-switcher";
import { FooterStatus } from "./footer-status";
import { ShortcutHints } from "./shortcut-hints";
import { SyncIndicator } from "./sync-indicator.component";
import { SyncStatus } from "./sync-status";
import { Theme } from "./theme";
import { TopBar } from "./top-bar";
import { IconComponent } from "../../shared/ui/icon/icon.component";

/** App frame: top bar, the routed page and the footer. Pages fill the sync, status and hint slots. */
@Component({
  selector: "app-shell",
  imports: [
    IconComponent,
    ErrorMessageComponent,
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
      @if (topBar.back(); as back) {
        <a class="back-link" [routerLink]="back.route">
          <svg appIcon name="arrow-left" [size]="14"></svg>
          <span>{{ back.label }}</span>
          <kbd>{{ back.shortcut }}</kbd>
        </a>
      }
      <strong class="logo" i18n="@@shell.logo">ZenDiff</strong>
      @if (!topBar.bare()) {
        @if (topBar.connection(); as name) {
          <span class="connection label">
            <svg appIcon name="plug" [size]="16"></svg>
            <span>{{ name }}</span>
          </span>
        } @else {
          <button
            mat-button
            type="button"
            class="connection"
            [matMenuTriggerFor]="connectionMenu"
            [attr.aria-label]="switcher.activeName() || connectionLabel"
          >
            <svg appIcon name="plug" [size]="16"></svg>
            <span class="name">{{ switcher.activeName() }}</span>
            <svg appIcon name="chevron-down" [size]="14"></svg>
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
      <span class="spacer"></span>
      @if (!topBar.bare() && sync.available()) {
        <app-sync-indicator />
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
          <svg appIcon name="moon" [size]="18"></svg>
        } @else {
          <svg appIcon name="sun" [size]="18"></svg>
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
    .connection {
      gap: 6px;
      --mat-button-text-label-text-color: var(--mat-sys-on-surface-variant);
      white-space: nowrap;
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
    .logo {
      color: var(--mat-sys-primary);
    }
    .back-link {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 6px;
      border-radius: 2px;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
      text-decoration: none;
      white-space: nowrap;

      &:hover {
        background: var(--app-row-hover);
        color: var(--mat-sys-on-surface);
      }

      &:focus-visible {
        outline: 2px solid var(--app-focus);
        outline-offset: 1px;
      }

      kbd {
        padding: 0 4px;
        border: 1px solid var(--mat-sys-outline);
        border-radius: 2px;
        color: var(--mat-sys-on-surface-variant);
        font: var(--mat-sys-label-small);
      }
    }
    .spacer {
      flex: 1;
    }
    .switch-error {
      padding: 4px 16px;
      border-bottom: 1px solid var(--app-danger);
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
  private readonly navigation = toSignal(
    inject(Router).events.pipe(filter((e) => e instanceof NavigationEnd)),
  );
  // The connections page shows the list error itself, with a retry.
  protected readonly listError = computed(() =>
    this.navigation()?.urlAfterRedirects.split(/[?#]/)[0] === "/connections"
      ? undefined
      : this.switcher.error(),
  );
  protected readonly switchError = signal<AppError | undefined>(undefined);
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
    if (item.active) {
      return;
    }
    this.switchError.set(undefined);
    try {
      await this.switcher.activate(item.id);
    } catch (error) {
      this.switchError.set(AppError.from(error));
    }
  }
}
