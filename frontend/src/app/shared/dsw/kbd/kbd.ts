// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-217-g6edcfa6a; rerun bin/preset.
import { Directive } from "@angular/core";

/**
 * A key label in the code font: `<kbd dswKbd>Ctrl</kbd> <kbd dswKbd>K</kbd>`, one `kbd` for each key. It takes the
 * colour of the text around it, so it reads on any surface.
 */
@Directive({
  selector: "kbd[dswKbd]",
  host: { class: "dsw-kbd" },
})
export class KbdDirective {}
