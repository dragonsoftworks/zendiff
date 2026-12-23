// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";

/**
 * Calm placeholder for a list that is loading: rows of a title bar over a shorter meta bar, at the final row height so
 * nothing shifts when content lands. The bars are hidden from assistive technology; the loading region says it is busy.
 */
@Component({
  selector: "dsw-row-skeleton",
  template: `
    <div class="dsw-skeleton" aria-hidden="true">
      @for (n of rows(); track n) {
        <div class="row" [style.height.px]="rowHeight()">
          <span class="dsw-bar" [style.width.%]="titleWidth()"></span>
          <span class="dsw-bar" [style.width.%]="metaWidth()"></span>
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
  /** The height of the rows it stands in for, in px. */
  readonly rowHeight = input(44);
  /** Width of the title bar, in percent. */
  readonly titleWidth = input(55);
  /** Width of the meta bar, in percent. */
  readonly metaWidth = input(35);

  protected readonly rows = computed(() =>
    Array.from({ length: this.count() }, (_, i) => i),
  );
}
