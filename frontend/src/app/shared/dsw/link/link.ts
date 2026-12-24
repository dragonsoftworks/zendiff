// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { computed, Directive, input } from "@angular/core";

/** The look of a `dswLink`: underlined in running text, or never underlined with accent on hover and a focus ring. */
export enum DswLinkKind {
  Inline = "inline",
  Quiet = "quiet",
}

/**
 * A link in the theme's colours. `inline` (default) is underlined; `quiet` keeps the surrounding text colour, is
 * never underlined, takes the accent on hover and shows the kit focus ring on keyboard focus (nav, tree and card links).
 *
 *     <a dswLink href="/docs">Docs</a>
 *     <a dswLink kind="quiet" href="/docs">Docs</a>
 */
@Directive({
  selector: "a[dswLink]",
  host: {
    class: "dsw-link",
    "[class.dsw-link-quiet]": "quiet()",
  },
})
export class LinkDirective {
  /** `inline` (default) or `quiet`. */
  readonly kind = input<`${DswLinkKind}`>(DswLinkKind.Inline);
  protected readonly quiet = computed(() => this.kind() === "quiet");
}
