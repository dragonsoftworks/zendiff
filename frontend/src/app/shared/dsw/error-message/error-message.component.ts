// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/**
 * An error in words, announced to screen readers: `<dsw-error-message [message]="text" [retryAfterSeconds]="wait" />`.
 * The app turns its error into text in the user's language; projected content (a link, a retry button) follows it.
 * Nothing renders without a message.
 */
@Component({
  selector: "dsw-error-message",
  template: `
    @if (message(); as text) {
      <p role="alert" class="error">
        {{ text }}
        @if (retryAfterSeconds(); as seconds) {
          <span i18n="@@dsw.error-message.retry-after"
            >Try again in {{ seconds }} s.</span
          >
        }
        <ng-content />
      </p>
    }
  `,
  styleUrl: "./error-message.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorMessageComponent {
  /** The error text, already in the user's language. */
  readonly message = input<string>();
  /** The wait the server asked for (Retry-After), in seconds. */
  readonly retryAfterSeconds = input<number>();
}
