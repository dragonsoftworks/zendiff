// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Directive } from "@angular/core";

/**
 * The small uppercase label above a group of content, on any heading or div: `<h2 dswEyebrow>Members</h2>` or
 * `<div dswEyebrow>Settings</div>`. The label text role in spaced capitals, in the
 * on-surface-variant colour. Sets no role.
 */
@Directive({
  selector: "[dswEyebrow]",
  host: { class: "dsw-eyebrow" },
})
export class EyebrowDirective {}
