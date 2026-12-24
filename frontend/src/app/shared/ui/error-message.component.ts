import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { ErrorMessageComponent as DswErrorMessageComponent } from "../../shared/dsw/error-message/error-message.component";
import { TokenLinkComponent } from "./token-link.component";
import { errorText } from "../util/error-text";
import type { AppError } from "../util/app-error";

/** A backend failure in words, with the wait it asked for and a link to create a token. */
@Component({
  selector: "app-error-message",
  template: `
    <dsw-error-message [message]="message()">
      @if (error(); as e) {
        @if (e.retryAfterSeconds !== undefined) {
          <span i18n="@@error.retryAfter"
            >Try again in {{ e.retryAfterSeconds }} s.</span
          >
        }
        @if (e.tokenPageUrl; as url) {
          <app-token-link [url]="url" />
        }
      }
    </dsw-error-message>
  `,
  imports: [DswErrorMessageComponent, TokenLinkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorMessageComponent {
  readonly error = input<AppError | undefined>();
  protected readonly message = computed(() => {
    const e = this.error();
    return e && errorText(e.code, e.message, e.requiredScopes);
  });
}
