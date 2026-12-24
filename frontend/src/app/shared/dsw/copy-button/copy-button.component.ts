// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { FocusMonitor } from "@angular/cdk/a11y";
import { NgTemplateOutlet } from "@angular/common";
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ErrorHandler,
  inject,
  input,
  linkedSignal,
} from "@angular/core";
import { ButtonDirective } from "../button/button";
import { IconComponent } from "../icon/icon.component";
import type { DswIconName } from "../icon/icons";
import { OverlapDirective } from "../layout/layout";
import { RevealDirective } from "../reveal/reveal";

/** How long the copied check stays shown, in milliseconds. */
export const DSW_COPIED_MS = 2000;

/** The outcome of the last copy: nothing yet (or reset), copied, or refused by the browser. */
export enum DswCopyState {
  Idle = "idle",
  Copied = "copied",
  Failed = "failed",
}

let nextNameId = 0;

/**
 * Copies a text to the clipboard: `<dsw-copy-button [text]="link" />`. A quiet icon button; after a copy the icon
 * swaps to a check for 2 s and the name says "Copied"; a refused copy shows the alert icon, says "Copy failed" and
 * goes to the ErrorHandler. One polite live region announces the outcome (no toast). Showing another `text` starts
 * over. `label` names the idle button ("Copy link"), `icon` is its idle icon; the copied and failed names are the
 * kit's translated ids. `withText` makes a `secondary` button that shows the name as text, as wide as the widest of
 * the three names. A `matTooltip` on `<dsw-copy-button>` works, on hover and on keyboard focus.
 */
@Component({
  selector: "dsw-copy-button",
  imports: [
    ButtonDirective,
    IconComponent,
    NgTemplateOutlet,
    OverlapDirective,
    RevealDirective,
  ],
  template: `
    <ng-template #idle>
      @if (label(); as text) {
        {{ text }}
      } @else {
        <ng-container i18n="@@dsw.copy-button.copy">Copy</ng-container>
      }
    </ng-template>
    <ng-template #copied>
      <ng-container i18n="@@dsw.copy-button.copied">Copied</ng-container>
    </ng-template>
    <ng-template #failed>
      <ng-container i18n="@@dsw.copy-button.failed">Copy failed</ng-container>
    </ng-template>
    @if (withText()) {
      <button
        dswButton="secondary"
        type="button"
        [size]="size()"
        (click)="copy()"
      >
        <span dswOverlap>
          <span dswReveal [shown]="state() === states.Idle">
            <ng-container [ngTemplateOutlet]="idle" />
          </span>
          <span dswReveal [shown]="state() === states.Copied">
            <ng-container [ngTemplateOutlet]="copied" />
          </span>
          <span dswReveal [shown]="state() === states.Failed">
            <ng-container [ngTemplateOutlet]="failed" />
          </span>
        </span>
      </button>
    } @else {
      <button
        dswButton="quiet"
        icon
        [attr.aria-labelledby]="nameId"
        type="button"
        [size]="size()"
        (click)="copy()"
      >
        <svg appIcon [name]="iconName()"></svg>
        <span class="name" [id]="nameId">
          @switch (state()) {
            @case (states.Copied) {
              <ng-container [ngTemplateOutlet]="copied" />
            }
            @case (states.Failed) {
              <ng-container [ngTemplateOutlet]="failed" />
            }
            @default {
              <ng-container [ngTemplateOutlet]="idle" />
            }
          }
        </span>
      </button>
    }
    <span class="live" aria-live="polite" aria-atomic="true">
      @switch (state()) {
        @case (states.Copied) {
          <ng-container i18n="@@dsw.copy-button.copied-live"
            >Copied</ng-container
          >
        }
        @case (states.Failed) {
          <ng-container i18n="@@dsw.copy-button.failed-live"
            >Copy failed</ng-container
          >
        }
      }
    </span>
  `,
  styleUrl: "./copy-button.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CopyButtonComponent {
  /** What is copied. */
  readonly text = input.required<string>();
  /** The icon of the idle button. */
  readonly icon = input<DswIconName>("copy");
  /** A `secondary` button showing the name as text instead of an icon. */
  readonly withText = input(false, { transform: booleanAttribute });
  /** The name of the idle button; default "Copy". */
  readonly label = input<string>();
  /** The button size; unset follows the container, like every kit button. */
  readonly size = input<"" | "xs" | "sm" | "md" | "lg">("");

  protected readonly nameId = `dsw-copy-name-${nextNameId++}`;
  protected readonly states = DswCopyState;
  protected readonly state = linkedSignal<string, DswCopyState>({
    source: this.text,
    computation: () => DswCopyState.Idle,
  });
  private readonly errors = inject(ErrorHandler);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const focus = inject(FocusMonitor);
    // Children included: an app's matTooltip on the host shares this monitor and so sees the button's keyboard focus.
    focus.monitor(host, true);
    inject(DestroyRef).onDestroy(() => {
      focus.stopMonitoring(host);
      this.clear();
    });
  }

  protected iconName(): DswIconName {
    switch (this.state()) {
      case DswCopyState.Copied:
        return "check";
      case DswCopyState.Failed:
        return "circle-alert";
      case DswCopyState.Idle:
        return this.icon();
    }
  }

  protected async copy(): Promise<void> {
    this.clear();
    try {
      await navigator.clipboard.writeText(this.text());
    } catch (error) {
      this.errors.handleError(error);
      this.state.set(DswCopyState.Failed);
      return;
    }
    this.state.set(DswCopyState.Copied);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.state.set(DswCopyState.Idle);
    }, DSW_COPIED_MS);
  }

  private clear(): void {
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }
}
