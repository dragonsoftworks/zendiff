// Copied from dsw-guidelines presets/angular @ v1.0.0-831-geea5b47; do not edit, rerun bin/preset.
import { ChangeDetectionStrategy, Component } from "@angular/core";

/** A separator in a `dsw-menu`: 1px surface-variant hairline with 8px space above and below (Zendiff's mat-menu divider). */
@Component({
  selector: "dsw-menu-divider",
  template: "",
  host: { class: "dsw-menu-divider", role: "separator" },
  styleUrl: "./menu-divider.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuDividerComponent {}
