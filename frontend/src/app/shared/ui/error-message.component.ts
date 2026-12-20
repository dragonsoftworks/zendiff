import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { errorText } from "../util/error-text";
import type { AppError } from "../util/app-error";

@Component({
  selector: "app-error-message",
  template: `
    @if (error(); as e) {
      <p role="alert" class="error">
        {{ text(e.code, e.message, e.requiredScopes) }}
        @if (e.retryAfterSeconds !== undefined) {
          <span i18n="@@error.retryAfter"
            >Try again in {{ e.retryAfterSeconds }} s.</span
          >
        }
        @if (e.tokenPageUrl; as url) {
          <a class="token-link" [href]="url" i18n="@@error.createToken"
            >Create token</a
          >
        }
      </p>
    }
  `,
  styles: `
    .error {
      margin: 0;
      color: var(--mat-sys-error);
    }
    .token-link {
      margin-left: 6px;
      color: var(--mat-sys-primary);
      text-decoration: underline;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorMessageComponent {
  readonly error = input<AppError | undefined>();
  protected readonly text = errorText;
}
