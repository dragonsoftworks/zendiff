import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TokenLinkComponent } from "./token-link.component";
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
          <app-token-link [url]="url" />
        }
      </p>
    }
  `,
  styles: `
    .error {
      margin: 0;
      color: var(--mat-sys-error);
    }
  `,
  imports: [TokenLinkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorMessageComponent {
  readonly error = input<AppError | undefined>();
  protected readonly text = errorText;
}
