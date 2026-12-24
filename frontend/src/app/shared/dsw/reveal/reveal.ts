// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Directive, input } from "@angular/core";

/**
 * Shows or hides an element with a short fade. While hidden it is `inert` (no focus, no clicks, not read by a screen
 * reader) but keeps its space, so nothing shifts. Reduced motion shows and hides it at once. There is no slide: the kit
 * stylesheet bans placement transforms.
 *
 *     <div dswReveal [shown]="editing()">…</div>
 */
@Directive({
  selector: "[dswReveal]",
  host: {
    class: "dsw-reveal",
    "[class.dsw-reveal-shown]": "shown()",
    "[attr.inert]": "shown() ? null : ''",
  },
})
export class RevealDirective {
  /** Whether the element is visible and usable. */
  readonly shown = input.required<boolean>();
}

export const DSW_REVEAL = [RevealDirective] as const;
