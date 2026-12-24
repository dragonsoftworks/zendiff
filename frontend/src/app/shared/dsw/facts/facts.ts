// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-217-g6edcfa6a; rerun bin/preset.
import { Directive } from "@angular/core";

/**
 * Terms and their values: `<dl dswFacts><dt>Branch</dt><dd>main</dd></dl>`. Two aligned columns, the first as wide as
 * its longest term, at most two fifths of the list; longer text wraps in its column.
 */
@Directive({
  selector: "dl[dswFacts]",
  host: { class: "dsw-facts" },
})
export class FactsDirective {}
