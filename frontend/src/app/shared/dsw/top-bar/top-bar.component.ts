// Copied from dsw-guidelines presets/angular @ v1.0.0-851-gc7c22e1; do not edit, rerun bin/preset.
import { ChangeDetectionStrategy, Component } from "@angular/core";

/**
 * The shell's one header (rule 47): three slots filled by content projection.
 *
 *     <dsw-top-bar>
 *       <strong dswTopBarStart>…brand…</strong>
 *       <a class="back">…crumbs or search…</a>
 *       <button dswButton="quiet" size="md" icon dswTopBarEnd aria-label="Undo">…</button>
 *     </dsw-top-bar>
 *
 * Start (`dswTopBarStart`): brand and app switchers. Middle (anything else): search or crumbs; it takes the free width.
 * End (`dswTopBarEnd`): actions and the account, right-aligned in a slot at least `--dsw-top-bar-slot` wide, so a
 * signed-out bar keeps start and middle where the signed-in bar has them. Block size: `--dsw-top-bar-height`.
 * Bar actions are the kit's quiet md buttons (`dswButton="quiet" size="md"`, `icon` alone), which the bar's control
 * size also sets for un-sized children.
 */
@Component({
  selector: "dsw-top-bar",
  template: `
    <header class="bar">
      <div class="start"><ng-content select="[dswTopBarStart]" /></div>
      <div class="middle"><ng-content /></div>
      <div class="end"><ng-content select="[dswTopBarEnd]" /></div>
    </header>
  `,
  styleUrl: "./top-bar.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopBarComponent {}
