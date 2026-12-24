// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { booleanAttribute, computed, Directive, input } from "@angular/core";

/** The inside of a `dswCard`: `card` everywhere, or `section` from the medium window class up. */
export enum DswCardPadding {
  /** Round dense rows or buttons that pad themselves: a floating menu or toolbar. */
  Line = "line",
  Card = "card",
  Section = "section",
}

/**
 * A bordered surface. `filled` gives it the container background. `padding="section"` is `card` on compact windows and
 * `section` from medium up. On a link or a button the whole card is the control: accent border on hover, the focus ring,
 * no underline. It sets no gap: a `dswStack` on the same element lays out what is inside.
 *
 *     <section dswCard dswStack>…</section>
 *     <div dswCard filled padding="section">…</div>
 *     <div dswCard filled padding="line">…rows or buttons that pad themselves…</div>
 *     <a dswCard href="/next">…</a>
 */
@Directive({
  selector: "[dswCard]",
  host: {
    class: "dsw-card",
    "[class.dsw-card-filled]": "filled()",
    "[class.dsw-card-line]": "tight()",
    "[class.dsw-card-section]": "roomy()",
  },
})
export class CardDirective {
  /** The container background instead of the one behind the card. */
  readonly filled = input(false, { transform: booleanAttribute });
  /** `line`, `card` (default) or `section`. */
  readonly padding = input<`${DswCardPadding}`>(DswCardPadding.Card);
  protected readonly tight = computed(() => this.padding() === "line");
  protected readonly roomy = computed(() => this.padding() === "section");
}
