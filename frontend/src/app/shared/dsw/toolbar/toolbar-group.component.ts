// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { ToolbarWidgetGroup } from "@angular/aria/toolbar";
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
} from "@angular/core";

/**
 * A toolbar group: a roving-focusable cluster inside `dsw-toolbar`, marked by a hairline divider from its neighbours.
 * The group's widgets navigate together with the toolbar's arrow keys; Alt+Arrow (or the perpendicular arrows) moves
 * between groups, as Angular Aria's toolbar group does.
 *
 *     <dsw-toolbar aria-label="Editor">
 *       <dsw-toolbar-group>
 *         <button type="button" dswToolbarItem dswButton="quiet" size="md" icon aria-label="Undo">…</button>
 *       </dsw-toolbar-group>
 *     </dsw-toolbar>
 */
@Component({
  selector: "dsw-toolbar-group",
  template: `<ng-content />`,
  styleUrl: "./toolbar-group.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  hostDirectives: [{ directive: ToolbarWidgetGroup, inputs: ["disabled"] }],
  host: { class: "dsw-toolbar-group", role: "group" },
})
export class DswToolbarGroupComponent {
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
}
