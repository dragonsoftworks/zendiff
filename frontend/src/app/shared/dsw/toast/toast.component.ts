// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import { CLOCK } from "../../../core/clock";
import { ButtonDirective } from "../button/button";
import { IconComponent } from "../icon/icon.component";

/** Default time a toast stays on screen, in milliseconds. */
export const DSW_TOAST_TIMEOUT_MS = 5000;

/** True when the key came from another open overlay (dialog or menu): Escape belongs to it. */
function inOverlay(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest("dsw-toast") !== null) return false;
  return (
    target.closest(".cdk-overlay-container, [role='dialog'], [role='menu']") !==
    null
  );
}

/**
 * The toast itself, shown by `DswToast` on a CDK overlay. Bottom-centre, one at a time. It never takes focus:
 * its polite live region (assertive for errors) announces the message, and an optional action sits beside it.
 * Hovering or focusing it pauses the timeout; Escape dismisses it, and so does the Dismiss button of one that stays.
 */
@Component({
  selector: "dsw-toast",
  imports: [ButtonDirective, IconComponent],
  template: `
    <div
      class="toast"
      [class.is-error]="error()"
      [attr.role]="error() ? 'alert' : 'status'"
      [attr.aria-live]="error() ? 'assertive' : 'polite'"
      aria-atomic="true"
    >
      <span class="message">{{ message() }}</span>
      @if (action()) {
        <button
          dswButton="quiet"
          size="sm"
          class="action"
          type="button"
          (click)="actionTriggered.emit()"
        >
          {{ action() }}
        </button>
      }
      @if (duration() <= 0) {
        <button
          dswButton="quiet"
          icon
          size="sm"
          class="dismiss"
          type="button"
          aria-label="Dismiss"
          i18n-aria-label="@@dsw.toast.dismiss"
          (click)="dismissed.emit()"
        >
          <svg appIcon name="x"></svg>
        </button>
      }
    </div>
  `,
  styleUrl: "./toast.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    "(mouseenter)": "onPointerEnter()",
    "(mouseleave)": "onPointerLeave()",
    "(focusin)": "onFocusIn()",
    "(focusout)": "onFocusOut($event)",
    "(keydown.escape)": "onHostEscape($event)",
    "(document:keydown.escape)": "onDocumentEscape($event)",
  },
})
export class ToastComponent {
  /** The text shown in the toast. */
  readonly message = input.required<string>();
  /** Optional trailing action label, e.g. "Undo"; the button is omitted when empty. */
  readonly action = input("");
  /** Milliseconds before the toast dismisses itself; 0 keeps it until dismissed or acted on. */
  readonly duration = input(DSW_TOAST_TIMEOUT_MS);
  /** An error: the error colours, role="alert", aria-live="assertive". */
  readonly error = input(false, { transform: booleanAttribute });

  /** The action button was chosen. */
  readonly actionTriggered = output();
  /** The toast timed out, or Escape or its Dismiss button closed it. */
  readonly dismissed = output();

  protected readonly hovered = signal(false);
  protected readonly focused = signal(false);
  private readonly paused = computed(() => this.hovered() || this.focused());
  private readonly clock = inject(CLOCK);
  private remaining = 0;
  private lastDuration: number | undefined;

  constructor() {
    effect((onCleanup) => {
      const duration = this.duration();
      if (duration !== this.lastDuration) {
        this.lastDuration = duration;
        this.remaining = Math.max(0, duration);
      }
      if (this.paused() || this.remaining <= 0) return;
      const started = this.clock.now();
      const timer = setTimeout(() => {
        this.remaining = 0;
        this.dismissed.emit();
      }, this.remaining);
      onCleanup(() => {
        clearTimeout(timer);
        this.remaining = Math.max(
          0,
          this.remaining - (this.clock.now() - started),
        );
      });
    });
  }

  protected onPointerEnter(): void {
    this.hovered.set(true);
  }

  protected onPointerLeave(): void {
    this.hovered.set(false);
  }

  protected onFocusIn(): void {
    this.focused.set(true);
  }

  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget;
    const host = event.currentTarget;
    if (next instanceof Node && host instanceof Node && host.contains(next))
      return;
    this.focused.set(false);
  }

  protected onHostEscape(event: Event): void {
    if (event.defaultPrevented) return;
    event.stopPropagation();
    this.dismissed.emit();
  }

  protected onDocumentEscape(event: Event): void {
    if (event.defaultPrevented || inOverlay(event.target)) return;
    this.dismissed.emit();
  }
}
