// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-271-g2ab60fd8; rerun bin/preset.
import { NgTemplateOutlet } from "@angular/common";
import type { TemplateRef } from "@angular/core";
import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/**
 * The hover card panel, with the look of `dsw-popover`. It is hidden from screen readers and takes no focus: the link is
 * the way to the content. Use it through `[dswHoverCard]`, not directly.
 */
@Component({
  selector: "dsw-hover-card",
  imports: [NgTemplateOutlet],
  host: { "aria-hidden": "true", "[class.is-leaving]": "leaving()" },
  template: `
    <div class="panel">
      <ng-container
        [ngTemplateOutlet]="content()"
        [ngTemplateOutletContext]="{ $implicit: value() }"
      />
    </div>
  `,
  styleUrl: "./hover-card.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DswHoverCardComponent {
  readonly content = input.required<TemplateRef<unknown>>();
  readonly value = input<unknown>();
  /** The card is closing: it fades out before it is removed. */
  readonly leaving = input(false);
}
