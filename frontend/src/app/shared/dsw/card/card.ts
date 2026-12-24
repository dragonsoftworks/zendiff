// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { computed, Directive, input } from "@angular/core";

/** The fill of a `dswCard`: none by default, `filled` with the container surface, or `floating` with container-high. */
export enum DswCardFill {
  Filled = "filled",
  Floating = "floating",
}

/** The inside of a `dswCard`: `card` everywhere, or `section` from the medium window class up. */
export enum DswCardPadding {
  /** Round dense rows or buttons that pad themselves: a floating menu or toolbar. */
  Line = "line",
  Card = "card",
  Section = "section",
}

/**
 * A bordered surface. `fill="filled"` gives it the container background; `fill="floating"` the higher surface of a
 * floating panel. `padding="section"` is `card` on compact windows and `section` from medium up. On a link or a button
 * the whole card is the control: accent border on hover, the focus ring, no underline. It sets no gap: a `dswStack` on
 * the same element lays out what is inside.
 *
 *     <section dswCard dswStack>…</section>
 *     <div dswCard fill="filled" padding="section">…</div>
 *     <div dswCard fill="floating" padding="line">…rows or buttons that pad themselves…</div>
 *     <a dswCard href="/next">…</a>
 */
@Directive({
  selector: "[dswCard]",
  host: {
    class: "dsw-card",
    "[class.dsw-card-filled]": "fill() === 'filled'",
    "[class.dsw-card-floating]": "fill() === 'floating'",
    "[class.dsw-card-line]": "tight()",
    "[class.dsw-card-section]": "roomy()",
  },
})
export class CardDirective {
  /** `filled` (container surface), `floating` (the surface of a floating panel) or unset (no fill). */
  readonly fill = input<`${DswCardFill}`>();
  /** `line`, `card` (default) or `section`. */
  readonly padding = input<`${DswCardPadding}`>(DswCardPadding.Card);
  protected readonly tight = computed(() => this.padding() === "line");
  protected readonly roomy = computed(() => this.padding() === "section");
}
