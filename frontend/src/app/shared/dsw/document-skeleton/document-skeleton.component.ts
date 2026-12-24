// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";

/** The shape a `dsw-document-skeleton` draws: reading text, or code and diffs. */
export enum DswDocumentSkeletonShape {
  Document = "document",
  Code = "code",
}

/**
 * The shape of a page while it loads: the breadcrumb, title and subtitle above the first text lines, or only text
 * lines. Each box takes its final size so nothing moves when the page arrives. `shape="code"` draws code or diff lines:
 * indented bars beside a gutter.
 */
@Component({
  selector: "dsw-document-skeleton",
  template: `
    <div class="dsw-skeleton" aria-hidden="true">
      @if (crumbs()) {
        <div class="crumbs">
          <div class="dsw-bar dsw-bar-short crumb-bar"></div>
        </div>
      }
      @if (heading()) {
        <div class="title"><div class="dsw-block title-block"></div></div>
        <div class="dsw-bar dsw-bar-medium dek-bar"></div>
      }
      @if (shape() === shapes.Code) {
        <div class="code-skeleton" [class.only]="!heading()">
          @for (line of codeLines(); track line.n) {
            <div class="code-line">
              <span class="dsw-bar gutter"></span>
              <span
                class="code-body"
                [class.indent-1]="line.indent === 1"
                [class.indent-2]="line.indent === 2"
              >
                <span
                  class="dsw-bar code"
                  [class.dsw-bar-medium]="line.n % 3 === 1"
                  [class.dsw-bar-short]="line.n % 3 === 2"
                ></span>
              </span>
            </div>
          }
        </div>
      } @else {
        <div class="prose-skeleton" [class.only]="!heading()">
          @for (line of rows(); track line) {
            <div
              class="dsw-bar line"
              [class.dsw-bar-medium]="shortLast() && $last"
            ></div>
          }
        </div>
      }
    </div>
  `,
  styleUrl: "./document-skeleton.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentSkeletonComponent {
  /** How many text lines to draw. */
  readonly lines = input.required<number>();
  /** Shows the breadcrumb row above the title. */
  readonly crumbs = input(false, { transform: booleanAttribute });
  /** Shows the title and subtitle above the text; off for a text block alone. */
  readonly heading = input(true, { transform: booleanAttribute });
  /** Draws the last line shorter, as a paragraph ends. */
  readonly shortLast = input(false, { transform: booleanAttribute });
  /** `document` (default) draws reading text; `code` draws indented lines beside a gutter, for code or a diff. */
  readonly shape = input<`${DswDocumentSkeletonShape}`>(
    DswDocumentSkeletonShape.Document,
  );

  protected readonly shapes = DswDocumentSkeletonShape;
  protected readonly rows = computed(() =>
    Array.from({ length: this.lines() }, (_, i) => i),
  );
  protected readonly codeLines = computed(() =>
    this.rows().map((n) => ({ n, indent: [0, 1, 2, 1][n % 4] ?? 0 })),
  );
}
