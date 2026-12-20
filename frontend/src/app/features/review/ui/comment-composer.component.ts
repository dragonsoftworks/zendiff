import {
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
  protected readonly offlineTip = $localize`:@@review.composer.offline:Offline — your draft is kept until you reconnect`;
  protected readonly shortcutHint = isApplePlatform()
    ? $localize`:@@review.composer.hint.mac:⌘Enter Send · Esc Cancel`
    : $localize`:@@review.composer.hint.other:Ctrl+Enter Send · Esc Cancel`;

  private readonly textarea =
    viewChild<ElementRef<HTMLTextAreaElement>>("textarea");
  private readonly body = signal("");
  private debounceTimer: ReturnType<typeof setTimeout> | undefined;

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
      const next = this.draft();
      if (next !== this.control.value) {
        this.control.setValue(next, { emitEvent: false });
        this.body.set(next);
      }
    });

    effect(() => {
      if (this.autoFocus()) {
        this.textarea()?.nativeElement.focus();
      }
    });
  }

  protected onInput(): void {
    const value = this.control.value;
    this.body.set(value);
    this.clearDebounce();
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = undefined;
      this.draftChange.emit(value);
    }, DRAFT_DEBOUNCE_MS);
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
    this.clearDebounce();
    this.cancelled.emit();
  }

  /** Emits the value still waiting for the debounce, if any. */
  private flushDraft(): void {
    if (this.debounceTimer === undefined) {
      return;
    }
    this.clearDebounce();
    this.draftChange.emit(this.control.value);
  }

  private clearDebounce(): void {
    if (this.debounceTimer !== undefined) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = undefined;
    }
  }
}
