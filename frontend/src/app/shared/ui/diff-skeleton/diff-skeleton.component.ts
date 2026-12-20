import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/** Ragged code-like line pattern: [indent, width] in percent of the column. Fixed, so the skeleton never jumps. */
const PATTERN: readonly (readonly [number, number])[] = [
  [0, 42],
  [0, 28],
  [6, 55],
  [6, 38],
  [12, 62],
  [12, 30],
  [6, 24],
  [0, 18],
  [0, 0],
  [0, 48],
  [6, 66],
  [12, 40],
  [12, 52],
  [6, 20],
  [0, 34],
  [0, 0],
  [0, 58],
  [6, 44],
  [6, 70],
  [12, 26],
  [0, 16],
];
const LINES = 48;

interface Bar {
  readonly indent: number;
  readonly width: number;
}

const BARS: readonly Bar[] = Array.from({ length: LINES }, (_, i) => {
  const [indent, width] = PATTERN[i % PATTERN.length] ?? [0, 0];
  return { indent, width };
});

/** Calm placeholder for a diff that is loading: one column (unified) or two with a divider (split). */
@Component({
  selector: "app-diff-skeleton",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: "status",
    "aria-busy": "true",
    "[attr.aria-label]": "label",
    "[class.split]": "split()",
    class: "dsw-fade-in",
  },
  template: `
    @for (column of columns(); track column) {
      <div class="column">
        @for (bar of bars; track $index) {
          <div class="line">
            <span class="gutter dsw-block"></span>
            @if (bar.width > 0) {
              <span
                class="bar dsw-bar"
                [style.margin-left.%]="bar.indent"
                [style.width.%]="bar.width"
              ></span>
            }
          </div>
        }
      </div>
    }
  `,
  styleUrl: "./diff-skeleton.component.scss",
})
export class DiffSkeletonComponent {
  /** Two columns when true, one when false. */
  readonly split = input(true);

  protected readonly bars = BARS;
  protected readonly label = $localize`:@@diff.skeleton.label:Loading file`;

  protected columns(): readonly number[] {
    return this.split() ? [0, 1] : [0];
  }
}
