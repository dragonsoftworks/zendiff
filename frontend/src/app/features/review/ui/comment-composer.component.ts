import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import type { ElementRef } from "@angular/core";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatTooltipModule } from "@angular/material/tooltip";
import { debouncedQuery } from "../../../core/search/debounced-query";
import { isApplePlatform } from "../../../shared/util/platform";

/** Delay before `draftChange` fires after the last keystroke (`UI.md` section 4). */
export const DRAFT_DEBOUNCE_MS = 250;

/**
 * Markdown comment/reply composer with debounced draft persistence and Cmd/Ctrl+Enter send.
 * Uses `submitted`/`cancelled` instead of native `submit`/`cancel` event names (`no-output-native`).
 * Keeps the draft text on submit so failed saves preserve what the user wrote, and never auto-sends.
 */
@Component({
  selector: "app-comment-composer",
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatTooltipModule,
    ReactiveFormsModule,
  ],
  template: `
    <div class="composer">
      <mat-form-field
        class="field"
        [appearance]="'outline'"
        [subscriptSizing]="'dynamic'"
      >
        <textarea
          #textarea
          matInput
          rows="3"
          [formControl]="control"
          [placeholder]="placeholderText()"
          i18n-aria-label="@@review.composer.label"
          aria-label="Comment"
          (input)="onInput()"
          (keydown)="onKeydown($event)"
        ></textarea>
      </mat-form-field>

      <div class="actions">
        <span class="hint">{{ shortcutHint }}</span>
        <div class="buttons">
          <button
            mat-button
            type="button"
            class="cancel-btn"
            (click)="onCancel()"
            i18n="@@review.composer.cancel"
          >
            Cancel
          </button>
          <span
            class="send-wrap"
            [matTooltip]="offlineTip"
            [matTooltipDisabled]="!offline()"
          >
            <button
              mat-flat-button
              type="button"
              class="send-btn"
              [disabled]="!canSend()"
              [attr.aria-describedby]="offline() ? offlineId : null"
              (click)="trySubmit()"
            >
              {{ sendText() }}
            </button>
          </span>
        </div>
      </div>

      @if (offline()) {
        <p class="offline-note" [id]="offlineId" role="status">
          {{ offlineTip }}
        </p>
      }
    </div>
  `,
  styleUrl: "./comment-composer.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommentComposerComponent {
  readonly draft = input("");
  readonly placeholder = input<string>();
  readonly submitLabel = input<string>();
  readonly offline = input(false);
  readonly sending = input(false);
  readonly autoFocus = input(false);

  /**
   * Flushes the pending debounced value when the composer goes away. It is registered before
   * the outputs below, so it runs before they are torn down and the last keystrokes still reach
   * the parent (a destroyed output refuses to emit).
   */
  private readonly flushOnDestroy = inject(DestroyRef).onDestroy(() =>
    this.flushDraft(),
  );

  readonly draftChange = output<string>();
  readonly submitted = output<string>();
  readonly cancelled = output<void>();

  protected readonly control = new FormControl("", { nonNullable: true });
  protected readonly offlineId = "zd-composer-offline-note";
  protected readonly offlineTip = $localize`:@@review.composer.offline:Offline. Your draft is kept until you reconnect.`;
  protected readonly shortcutHint = isApplePlatform()
    ? $localize`:@@review.composer.hint.mac:⌘Enter Send · Esc Cancel`
    : $localize`:@@review.composer.hint.other:Ctrl+Enter Send · Esc Cancel`;

  private readonly textarea =
    viewChild<ElementRef<HTMLTextAreaElement>>("textarea");
  private readonly body = signal("");
  /** Each keystroke is a new object, so a repeated value still settles. */
  private readonly typed = signal({ value: "" });
  private readonly settled = debouncedQuery(this.typed, {
    delayMs: DRAFT_DEBOUNCE_MS,
    equal: () => false,
  });
  /** True from an input until its debounced value is emitted, flushed or cancelled. */
  private pending = false;

  protected readonly placeholderText = computed(
    () =>
      this.placeholder() ??
      $localize`:@@review.composer.placeholder:Write a comment…`,
  );
  protected readonly sendText = computed(
    () => this.submitLabel() ?? $localize`:@@review.composer.send:Send`,
  );
  protected readonly canSend = computed(
    () => !this.offline() && !this.sending() && this.body().trim().length > 0,
  );

  constructor() {
    effect(() => {
      const { value } = this.settled();
      if (!this.pending) return;
      this.pending = false;
      this.draftChange.emit(value);
    });

    effect(() => {
      const next = this.draft();
      if (next !== this.control.value) {
        this.control.setValue(next, { emitEvent: false });
        this.body.set(next);
      }
    });

    effect(() => {
      const textarea = this.textarea()?.nativeElement;
      if (this.autoFocus() && textarea !== undefined) {
        focusWhenAttached(textarea, FOCUS_ATTEMPTS);
      }
    });
    // A composer rendered into a diff view zone gets no second change detection
    // pass, so the effect above may never see its textarea: focus after render too.
    afterNextRender(() => {
      const textarea = this.textarea()?.nativeElement;
      if (this.autoFocus() && textarea !== undefined) {
        focusWhenAttached(textarea, FOCUS_ATTEMPTS);
      }
    });
  }

  protected onInput(): void {
    const value = this.control.value;
    this.body.set(value);
    this.pending = true;
    this.typed.set({ value });
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.onCancel();
      return;
    }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      event.stopPropagation();
      this.trySubmit();
    }
  }

  protected trySubmit(): void {
    if (!this.canSend()) {
      return;
    }
    this.submitted.emit(this.control.value);
  }

  protected onCancel(): void {
    this.pending = false;
    this.cancelled.emit();
  }

  /** Emits the value still waiting for the debounce, if any. */
  private flushDraft(): void {
    if (!this.pending) {
      return;
    }
    this.pending = false;
    this.draftChange.emit(this.control.value);
  }
}

/** Frames to wait for a composer inside a diff view zone, which Monaco shows after it renders. */
const FOCUS_ATTEMPTS = 10;

function focusWhenAttached(element: HTMLElement, attempts: number): void {
  // Monaco attaches a view zone hidden and shows it on its next render.
  if (element.isConnected && element.getClientRects().length > 0) {
    element.focus();
  } else if (attempts > 0) {
    requestAnimationFrame(() => focusWhenAttached(element, attempts - 1));
  }
}
