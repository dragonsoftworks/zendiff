import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatButtonModule } from "@angular/material/button";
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
import { ConnectionSwitcher } from "../connections/connection-switcher";
import { openConnectionInbox } from "../connections/open-connection";
import type { SwitcherItem } from "../connections/connection-switcher";
import { FooterStatus } from "./footer-status";
import { ShortcutHints } from "./shortcut-hints";
import { SyncIndicator } from "./sync-indicator.component";
import { SyncStatus } from "./sync-status";
import { Theme } from "../theme/theme";
import { TopBar } from "./top-bar";
import { IconComponent } from "../../shared/ui/icon/icon.component";
import { ButtonDirective } from "../../shared/dsw/button/button";
import { TopBarComponent } from "../../shared/dsw/top-bar/top-bar.component";

/** App frame: top bar, the routed page and the footer. Pages fill the sync, status and hint slots. */
@Component({
  selector: "app-shell",
  imports: [
    ButtonDirective,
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
    TopBarComponent,
  ],
  template: `
    <dsw-top-bar class="topbar">
      <strong class="logo" dswTopBarStart>
        <svg appLogoMark></svg>
        <span i18n="@@shell.logo">ZenDiff</span>
      </strong>
      @if (!topBar.bare()) {
        <!-- dsw-exception: Zendiff v1.2.0 connection button kept for the kit letter-spacing gap -->
        <button
          mat-button
          type="button"
          class="connection"
          dswTopBarStart
          [matMenuTriggerFor]="connectionMenu"
          [attr.aria-label]="switcher.activeName() || connectionLabel"
        >
          <span class="connection-content">
            <svg appIcon name="plug"></svg>
            <span class="name">{{ switcher.activeName() }}</span>
            <svg appIcon name="chevron-down" class="chevron"></svg>
          </span>
        </button>
      }
      <!-- After the logo and connection, so neither moves when a page adds it. -->
      @if (topBar.back(); as back) {
        <a class="back-link dsw-fade-in" [routerLink]="back.route">
          <svg appIcon name="arrow-left" [size]="14"></svg>
          <span>{{ back.label }}</span>
          <kbd>{{ back.shortcut }}</kbd>
        </a>
      }
      @if (!topBar.bare() && sync.available()) {
        <app-sync-indicator dswTopBarEnd />
      }
      <button
        dswButton="quiet"
        size="md"
        icon
        type="button"
        class="theme"
        dswTopBarEnd
        [attr.aria-label]="themeLabel"
        [matTooltip]="themeLabel"
        (click)="theme.toggle()"
      >
        @if (theme.light()) {
          <svg appIcon name="sun"></svg>
        } @else {
          <svg appIcon name="moon"></svg>
        }
      </button>
    </dsw-top-bar>
    <mat-menu #connectionMenu="matMenu">
      @for (item of switcher.items(); track item.id) {
        <button mat-menu-item type="button" class="item" (click)="pick(item)">
          <span class="check">
            @if (item.active) {
              <svg appIcon name="check"></svg>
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
  styleUrl: "./shell.component.scss",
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
      if (item.active && this.router.url.startsWith("/review")) {
        return;
      }
      await openConnectionInbox(this.switcher, this.router, item);
    } catch (error) {
      this.switchError.set(AppError.from(error));
    }
  }
}
