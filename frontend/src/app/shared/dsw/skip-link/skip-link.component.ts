// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-23-g1c591ae1; rerun bin/preset.
import { DOCUMENT } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from "@angular/core";

/**
 * The skip link: the first tab stop of a page, hidden until it has focus, then a button-sized link that moves focus to
 * the main region. `target` is the id of that region (default `main`); it gets `tabindex="-1"` when it has none, and
 * a non-control region shows no focus ring while interactive elements keep theirs. `label` replaces the default text
 * ("Skip to content") with text the app already translated.
 *
 *     <dsw-skip-link target="content" />
 *     <dsw-skip-link target="content" label="Skip to the article" />
 */
@Component({
  selector: "dsw-skip-link",
  template: `
    <a class="skip" [href]="'#' + target()" (click)="skip($event)">
      @if (label()) {
        {{ label() }}
      } @else {
        <ng-container i18n="@@dsw.skip-link.label"
          >Skip to content</ng-container
        >
      }
    </a>
  `,
  styleUrl: "./skip-link.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkipLinkComponent {
  /** The id of the region focus moves to; default `main`. */
  readonly target = input("main");
  /** Link text, already translated by the app; unset shows "Skip to content". */
  readonly label = input("");
  private readonly document = inject(DOCUMENT);

  protected skip(event: Event): void {
    const region = this.document.getElementById(this.target());
    if (!region) return;
    event.preventDefault();
    if (region.tabIndex < 0) {
      region.tabIndex = -1;
      region.classList.add("dsw-skip-target");
    }
    region.focus();
  }
}
