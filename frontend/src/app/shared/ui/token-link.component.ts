import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { LinkDirective } from "../../shared/dsw/link/link";

@Component({
  selector: "app-token-link",
  imports: [LinkDirective],
  template: `<a
    dswLink
    class="token-link"
    [href]="url()"
    i18n="@@error.createToken"
    >Create token</a
  >`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokenLinkComponent {
  readonly url = input.required<string>();
}
