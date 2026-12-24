import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ErrorHandler,
  afterNextRender,
  inject,
  viewChild,
} from "@angular/core";
import { ButtonDirective } from "../../../shared/dsw/button/button";
import { EmptyStateComponent } from "../../../shared/dsw/empty-state/empty-state.component";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
import { Router } from "@angular/router";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { inOverlay } from "../../../shared/util/overlay";
import { TopBar } from "../../../core/shell/top-bar";
import { LogoMark } from "../../../core/shell/logo-mark.component";

/** First launch: one action, add a connection. */
@Component({
  selector: "app-welcome-page",
  imports: [ButtonDirective, EmptyStateComponent, ...DSW_LAYOUT, LogoMark],
  host: { "(document:keydown.enter)": "onEnter($event)" },
  template: `
    <section dswCenter vertical>
      <div dswStack align="center" gap="card">
        <svg appLogoMark></svg>
        <strong i18n="@@connections.welcome.word">ZenDiff</strong>
        <h1 i18n="@@connections.welcome.title">
          Connect to your pull requests
        </h1>
        <dsw-empty-state>
          <ng-container i18n="@@connections.welcome.lead">
            ZenDiff reads open pull requests from your code host. Add a
            connection to start.
          </ng-container>
          <button
            #addButton
            dswEmptyStateAction
            dswButton
            type="button"
            class="add"
            i18n="@@connections.welcome.add"
            (click)="add()"
          >
            Add connection
          </button>
        </dsw-empty-state>
        <p i18n="@@connections.welcome.keychain">
          Your token stays in the system keychain.
        </p>
      </div>
    </section>
  `,
  styleUrl: "./welcome.page.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WelcomePage {
  private readonly router = inject(Router);
  private readonly errors = inject(ErrorHandler);
  private readonly button = viewChild.required("addButton", {
    read: ElementRef,
  });

  constructor() {
    const topBar = inject(TopBar);
    const hints = inject(ShortcutHints);
    topBar.setBare(true);
    hints.setHints(
      $localize`:@@connections.welcome.hints:Enter Add connection`,
    );
    inject(DestroyRef).onDestroy(() => {
      topBar.setBare(false);
      hints.setHints(undefined);
    });
    afterNextRender(() => {
      const el: unknown = this.button().nativeElement;
      if (el instanceof HTMLElement) el.focus();
    });
  }

  protected onEnter(event: Event): void {
    if (event.defaultPrevented || inOverlay(event.target)) {
      return;
    }
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest("button, a, input, textarea, select, [role='menu']") !==
        null
    ) {
      return;
    }
    this.add();
  }

  protected add(): void {
    this.router
      .navigate(["/connections/new"])
      .catch((error: unknown) => this.errors.handleError(error));
  }
}
