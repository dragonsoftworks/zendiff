import { ChangeDetectionStrategy, Component, input } from "@angular/core";

@Component({
  selector: "app-token-link",
  template: `<a class="token-link" [href]="url()" i18n="@@error.createToken"
    >Create token</a
  >`,
  styleUrl: "./token-link.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokenLinkComponent {
  readonly url = input.required<string>();
}
