import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { RouterLink, RouterOutlet } from "@angular/router";
import { FooterStatus } from "./footer-status";

/** App frame: top bar, the routed page and the footer. The bars' slots stay empty until real data exists (M2). */
@Component({
  selector: "app-shell",
  imports: [MatButtonModule, RouterLink, RouterOutlet],
  template: `
    <header class="topbar">
      <strong class="logo" i18n="@@shell.logo">ZenDiff</strong>
      <span class="spacer"></span>
      <a
        mat-button
        class="settings"
        routerLink="/settings"
        i18n="@@shell.settings"
        >Settings</a
      >
    </header>
    <main><router-outlet /></main>
    <footer class="footer">
      <span class="status">{{ status.text() }}</span>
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
      background: var(--mat-sys-surface-container);
      font: var(--mat-sys-body-medium);
    }
    .footer {
      min-height: 24px;
      border-top: 1px solid var(--mat-sys-outline-variant);
      font: var(--mat-sys-body-small);
    }
    .status {
      overflow: hidden;
      color: var(--mat-sys-on-surface-variant);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .logo {
      color: var(--mat-sys-primary);
    }
    .spacer {
      flex: 1;
    }
    .settings {
      --mat-button-text-label-text-color: var(--mat-sys-on-surface-variant);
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
}
