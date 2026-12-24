// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  input,
  output,
} from "@angular/core";
import { ButtonDirective } from "../button/button";

/** What the button next to the error offers: run the failed action again, or reload the view. */
export enum DswErrorAction {
  Retry = "retry",
  Reload = "reload",
}

/**
 * An error in words, announced to screen readers: `<dsw-error-message [message]="text" [retryAfterSeconds]="wait" />`.
 * The app turns its error into text in the user's language; projected content (a link, a retry button) follows it.
 * `action="retry"` or `"reload"` adds the one button next to the text ("Try again", "Reload"); `actioned` fires on click;
 * `busy` while that action runs, with the message still shown.
 * `stroked` makes it a secondary button, for an error in a dialog or panel. `inline` puts the text and actions in one
 * wrapping row (default stacked). Content marked `dswErrorActions` sits beside the action in both layouts.
 * Nothing renders without a message, and the part then takes no room, not even a gap.
 */
@Component({
  selector: "dsw-error-message",
  imports: [ButtonDirective],
  template: `
    @if (message(); as text) {
      <div class="message" [class.inline]="inline()">
        <p role="alert" class="error">
          {{ text }}
          @if (retryAfterSeconds(); as seconds) {
            <span i18n="@@dsw.error-message.retry-after">{seconds, plural,
              =1 {Try again in 1 second.}
              other {Try again in {{ seconds }} seconds.}
            }</span>
          }
          <ng-content />
        </p>
        <div class="actions">
          @if (action(); as kind) {
            <button
              [dswButton]="stroked() ? 'secondary' : 'quiet'"
              type="button"
              class="action"
              [busy]="busy()"
              (click)="actioned.emit(kind)"
            >
              @if (kind === actions.Reload) {
                <ng-container i18n="@@dsw.error-message.reload"
                  >Reload</ng-container
                >
              } @else {
                <ng-container i18n="@@dsw.error-message.try-again"
                  >Try again</ng-container
                >
              }
            </button>
          }
          <ng-content select="[dswErrorActions]" />
        </div>
      </div>
    }
  `,
  styleUrl: "./error-message.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[class.dsw-nothing]": "!message()" },
})
export class ErrorMessageComponent {
  /** The error text, already in the user's language. */
  readonly message = input<string>();
  /** The wait the server asked for (Retry-After), in seconds. */
  readonly retryAfterSeconds = input<number>();
  /** `retry` or `reload` adds the action button; unset adds none. */
  readonly action = input<`${DswErrorAction}`>();
  /** The action runs: its button is busy. */
  readonly busy = input(false, { transform: booleanAttribute });
  /** A secondary (outlined) action button instead of a quiet one. */
  readonly stroked = input(false, { transform: booleanAttribute });
  /** Put the text and actions in one wrapping row instead of stacked. */
  readonly inline = input(false, { transform: booleanAttribute });
  /** Fires with the action when the button is clicked. */
  readonly actioned = output<`${DswErrorAction}`>();

  protected readonly actions = DswErrorAction;
}
