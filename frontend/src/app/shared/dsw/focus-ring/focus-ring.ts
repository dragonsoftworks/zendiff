// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { booleanAttribute, Directive, input } from "@angular/core";

/**
 * The kit focus ring on an element that is not a kit control. `inset` draws it inside the box, for a full-bleed row
 * whose parent clips the outer ring.
 *
 *     <a dswFocusRing href="/a">…</a>
 *     <li dswFocusRing inset tabindex="0">…</li>
 */
@Directive({
  selector: "[dswFocusRing]",
  host: {
    class: "dsw-focus-ring",
    "[class.dsw-focus-ring-inset]": "inset()",
  },
})
export class FocusRingDirective {
  /** Draw the ring inside the element's box instead of outside it. */
  readonly inset = input(false, { transform: booleanAttribute });
}

export const DSW_FOCUS_RING = [FocusRingDirective] as const;
