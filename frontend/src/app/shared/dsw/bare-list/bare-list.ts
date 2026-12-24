// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Directive } from "@angular/core";

/**
 * A list with no markers, margin or padding. It keeps `role="list"`, which Safari drops once `list-style` is `none`.
 *
 *     <ul dswBareList><li>…</li></ul>
 */
@Directive({
  selector: "ul[dswBareList], ol[dswBareList]",
  host: {
    class: "dsw-bare-list",
    role: "list",
  },
})
export class BareListDirective {}
