// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { ChangeDetectionStrategy, Component } from "@angular/core";

/** A separator in a `dsw-menu`: 1px surface-variant hairline with 8px space above and below. */
@Component({
  selector: "dsw-menu-divider",
  template: "",
  host: { class: "dsw-menu-divider", role: "separator" },
  styleUrl: "./menu-divider.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuDividerComponent {}
