// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  input,
} from "@angular/core";

/**
 * The shell's one header (one-header): three slots filled by content projection.
 *
 *     <dsw-top-bar>
 *       <strong dswTopBarStart>…brand…</strong>
 *       <a class="back">…crumbs or search…</a>
 *       <button type="button" dswButton="quiet" icon dswTopBarEnd aria-label="Undo">…</button>
 *     </dsw-top-bar>
 *
 * Start (`dswTopBarStart`): brand and app switchers. Middle (anything else): search or crumbs; it takes the free width.
 * End (`dswTopBarEnd`): actions and the account, right-aligned in a slot at least `--dsw-top-bar-slot` wide, so a
 * signed-out bar keeps start and middle where the signed-in bar has them. Block size: `--dsw-top-bar-height`.
 * In a narrow bar the middle gives way first and the end keeps its width; the start shrinks only once the middle has no
 * room left. A text in the start or the middle carries `dswTruncate`, so it ends in an ellipsis.
 * `middleOnly` gives the room of start and end to the middle, for an opened search on a phone: they are not drawn and
 * cannot be focused meanwhile, so move the focus into the middle when you set it.
 *
 * Bar actions are the kit's quiet buttons with no `size` (`dswButton="quiet"`, `icon` alone): the bar sets sm for its
 * children.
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
  host: { "data-dsw-size": "sm", "[class.is-middle-only]": "middleOnly()" },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopBarComponent {
  /** Only the middle slot shows. */
  readonly middleOnly = input(false, { transform: booleanAttribute });
}
