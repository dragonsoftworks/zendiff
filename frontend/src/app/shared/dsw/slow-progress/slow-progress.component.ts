// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  numberAttribute,
  signal,
} from "@angular/core";
import { MatProgressBarModule } from "@angular/material/progress-bar";

/**
 * A thin indeterminate bar for data that is refreshing while the old data stays on screen (see `keepPrevious`). It
 * draws only after `delay` ms of `loading`, so a fast load shows nothing; it is the one allowed progress bar (`dsw/skeletons`
 * bans `mat-progress-bar` everywhere else).
 *
 *     <dsw-slow-progress [loading]="rows.isLoading()" />
 *
 * Place it at the top edge of the area it refreshes; it takes no layout space (2px, absolutely placed in its host), and
 * while it draws nothing it is not in the layout at all. As the first part of a `dswStack` it lies over the stack's top
 * edge and adds no gap, so nothing moves when it comes or goes.
 */
@Component({
  selector: "dsw-slow-progress",
  imports: [MatProgressBarModule],
  template: `
    @if (shown()) {
      <mat-progress-bar
        mode="indeterminate"
        aria-label="Loading"
        i18n-aria-label="@@dsw.slow-progress.label"
      />
    }
  `,
  styleUrl: "./slow-progress.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "dsw-slow-progress", "[class.dsw-nothing]": "!shown()" },
})
export class SlowProgressComponent {
  /** True while the data loads. */
  readonly loading = input(false, { transform: booleanAttribute });
  /** Milliseconds `loading` must last before the bar appears. */
  readonly delay = input(300, { transform: numberAttribute });

  protected readonly shown = signal(false);

  constructor() {
    effect((onCleanup) => {
      if (!this.loading()) {
        this.shown.set(false);
        return;
      }
      const timer = setTimeout(() => this.shown.set(true), this.delay());
      onCleanup(() => clearTimeout(timer));
    });
  }
}
