// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";

/** The rows of the row scale (kit.md "Rows"): 28, 32 and 44 px. */
export enum DswRowDensity {
  Dense = "dense",
  Row = "row",
  TwoLine = "two-line",
}

/** The height of each row of the row scale. */
export const DSW_ROW_HEIGHT: Record<`${DswRowDensity}`, string> = {
  [DswRowDensity.Dense]: "var(--dsw-row-dense)",
  [DswRowDensity.Row]: "var(--dsw-row)",
  [DswRowDensity.TwoLine]: "var(--dsw-row-two-line)",
};

/**
 * Calm placeholder for a list that is loading: rows of a title bar, over a shorter meta bar where the row has two lines, at the height of the kit's row so
 * nothing shifts when content lands. The bars are hidden from assistive technology; the loading region says it is busy.
 */
@Component({
  selector: "dsw-row-skeleton",
  template: `
    <div class="dsw-skeleton" aria-hidden="true">
      @for (n of rows(); track n) {
        <div class="row" [style.height]="height()">
          <span class="dsw-bar" [style.width.%]="titleWidth()"></span>
          @if (density() === twoLine) {
            <span class="dsw-bar" [style.width.%]="metaWidth()"></span>
          }
        </div>
      }
    </div>
  `,
  styleUrl: "./row-skeleton.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RowSkeletonComponent {
  /** How many rows to draw. */
  readonly count = input(3);
  /** The row of the row scale it stands in for (kit.md "Rows"); it follows touch as the row does. */
  readonly density = input<`${DswRowDensity}`>(DswRowDensity.TwoLine);
  /** Width of the title bar, in percent. */
  readonly titleWidth = input(55);
  /** Width of the meta bar, in percent. */
  readonly metaWidth = input(35);

  protected readonly twoLine = DswRowDensity.TwoLine;
  protected readonly height = computed(() => DSW_ROW_HEIGHT[this.density()]);
  protected readonly rows = computed(() =>
    Array.from({ length: this.count() }, (_, i) => i),
  );
}
