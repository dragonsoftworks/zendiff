import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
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
import { DSW_APP_SHELL } from "../../shared/dsw/app-shell/app-shell.component";
import { DSW_BUTTON } from "../../shared/dsw/button/button";
import { DSW_ICON } from "../../shared/dsw/icon/icon.component";
import { DSW_LAYOUT } from "../../shared/dsw/layout/layout";
import { LinkDirective } from "../../shared/dsw/link/link";
import { DSW_MENU } from "../../shared/dsw/menu/menu.component";
import { DSW_THEME_SWITCH } from "../../shared/dsw/theme-switch/theme-switch.component";
import { TopBarComponent } from "../../shared/dsw/top-bar/top-bar.component";
import { TruncateDirective } from "../../shared/dsw/truncate/truncate";

/** App frame: top bar, the routed page and the footer. Pages fill the sync, status and hint slots. */
@Component({
  selector: "app-shell",
  imports: [
    DSW_APP_SHELL,
    DSW_BUTTON,
    DSW_ICON,
    DSW_LAYOUT,
    DSW_MENU,
    DSW_THEME_SWITCH,
    ErrorMessageComponent,
    LinkDirective,
    LogoMark,
    RouterLink,
    RouterOutlet,
    SyncIndicator,
    TopBarComponent,
    TruncateDirective,
  ],
  template: `
    <dsw-app-shell>
      <dsw-top-bar dswShellHeader>
        <strong class="logo" dswCluster gap="label" dswTopBarStart>
          <svg appLogoMark></svg>
          <span i18n="@@core.shell.logo">ZenDiff</span>
        </strong>
        @if (!topBar.bare()) {
          <button
            dswButton="quiet"
            type="button"
            class="connection"
            dswTopBarStart
            [dswMenuTriggerFor]="connectionMenu"
            [attr.aria-label]="switcher.activeName() || connectionLabel"
          >
            <svg appIcon name="plug"></svg>
            <span class="name" dswTruncate>{{ switcher.activeName() }}</span>
            <svg appIcon name="chevron-down"></svg>
          </button>
        }
        <!-- After the logo and connection, so neither moves when a page adds it. -->
        @if (topBar.back(); as back) {
          <a
            class="back-link dsw-fade-in"
            dswLink
            kind="quiet"
            dswCluster
            nowrap
            gap="label"
            [routerLink]="back.route"
          >
            <svg appIcon name="arrow-left" size="sm"></svg>
            <span>{{ back.label }}</span>
            <kbd>{{ back.shortcut }}</kbd>
          </a>
        }
        @if (!topBar.bare() && sync.available()) {
          <app-sync-indicator dswTopBarEnd />
        }
        <dsw-theme-switch
          class="theme"
          dswTopBarEnd
          [choice]="theme.choice()"
          (choiceChange)="theme.set($event)"
        />
      </dsw-top-bar>
      @if (switchError() ?? listError(); as error) {
        <div class="shell-error" dswShellHeader>
          <app-error-message [error]="error" />
        </div>
      }
      <router-outlet />
      <footer class="footer" dswShellDock dswSplit stackBelow="compact">
        <span class="status" dswTruncate>{{ status.text() }}</span>
        <span class="hints">{{ hints.hints() }}</span>
      </footer>
    </dsw-app-shell>
    <ng-template #connectionMenu>
      <dsw-menu>
        @for (item of switcher.items(); track item.id) {
          <button
            dswMenuItem
            type="button"
            [icon]="item.active ? 'check' : ''"
            (cdkMenuItemTriggered)="pick(item)"
          >
            {{ item.name }}
          </button>
        }
        <dsw-menu-divider />
        <a dswMenuItem routerLink="/connections/new">
          <span i18n="@@core.shell.connection.add">Add connection…</span>
        </a>
        <a dswMenuItem routerLink="/connections">
          <span i18n="@@core.shell.connection.manage">
            Manage connections…
          </span>
        </a>
      </dsw-menu>
    </ng-template>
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
  protected readonly connectionLabel = $localize`:@@core.shell.connection.menu:Connections`;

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
