// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-251-g2c05d727; rerun bin/preset.
import { ChangeDetectionStrategy, Component } from "@angular/core";

/**
 * The link of a `dsw-tree` row, in the row's text colour: it covers the row, chevron and trailing slots excepted, so a
 * click anywhere on the row follows it.
 *
 *     <ng-template dswTreeRow let-node><a dswTreeLink [routerLink]="node.id">{{ node.label }}</a></ng-template>
 */
@Component({
  selector: "a[dswTreeLink]",
  template: `<ng-content />`,
  styleUrl: "./tree-link.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "dsw-link dsw-link-quiet" },
})
export class DswTreeLinkComponent {}
