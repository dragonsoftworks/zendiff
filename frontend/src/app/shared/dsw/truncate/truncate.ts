// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-271-g2ab60fd8; rerun bin/preset.
import { computed, Directive, input } from "@angular/core";

/** How many lines `dswTruncate` shows before it cuts the text with an ellipsis. */
export enum DswTruncateLines {
  One = "1",
  Two = "2",
  Three = "3",
  Four = "4",
}

/**
 * Cuts overflowing text with an ellipsis: one line, or a clamp of two to four. The element may shrink inside a flex row.
 *
 *     <span dswTruncate>A long name</span>
 *     <p dswTruncate lines="2">A long description</p>
 */
@Directive({
  selector: "[dswTruncate]",
  host: {
    class: "dsw-truncate",
    "[class.dsw-truncate-clamp]": "clamped()",
    "[style.--_truncate-lines]": "lines()",
  },
})
export class TruncateDirective {
  /** The lines kept before the cut: `1` (default) to `4`. */
  readonly lines = input<`${DswTruncateLines}`>(DswTruncateLines.One);
  protected readonly clamped = computed(() => this.lines() !== "1");
}
