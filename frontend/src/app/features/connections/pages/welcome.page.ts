import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  viewChild,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { Router } from "@angular/router";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { inOverlay } from "../../../shared/util/overlay";
import { TopBar } from "../../../core/shell/top-bar";
import { IconComponent } from "../../../shared/ui/icon/icon.component";

/** First launch: one action, add a connection. */
@Component({
  selector: "app-welcome-page",
  imports: [IconComponent, MatButtonModule],
  host: { "(document:keydown.enter)": "onEnter($event)" },
  template: `
    <section class="panel">
      <svg appIcon name="git-compare" [size]="40" class="mark"></svg>
      <strong class="word" i18n="@@connections.welcome.word">ZenDiff</strong>
      <h1 i18n="@@connections.welcome.title">Connect to your pull requests</h1>
      <p class="lead" i18n="@@connections.welcome.lead">
        ZenDiff reads open pull requests from your code host. Add a connection
        to start.
      </p>
      <button
        #addButton
        mat-flat-button
        type="button"
        class="add"
        i18n="@@connections.welcome.add"
        (click)="add()"
      >
        Add connection
      </button>
      <p class="hint" i18n="@@connections.welcome.keychain">
        Your token stays in the system keychain.
      </p>
    </section>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      /* Optically a little above center (~44% from top). */
      padding-bottom: 12vh;
    }
    .panel {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }
    .mark,
    .word {
      color: var(--mat-sys-primary);
    }
    .word {
      margin-top: 8px;
      font: var(--mat-sys-title-large);
      font-weight: 700;
    }
    h1 {
      margin: 32px 0 4px;
      font-size: 22px;
      line-height: 28px;
      font-weight: 700;
    }
    .lead,
    .hint {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
    .lead {
      font: var(--mat-sys-body-medium);
    }
    .hint {
      margin-top: 16px;
      font: var(--mat-sys-body-small);
    }
    .add {
      height: 40px;
      margin-top: 24px;
    }
    .add:focus,
    .add:focus-visible {
      outline: 2px solid var(--app-focus);
      outline-offset: 2px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WelcomePage {
  private readonly router = inject(Router);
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
    void this.router.navigate(["/connections/new"]);
  }
}
