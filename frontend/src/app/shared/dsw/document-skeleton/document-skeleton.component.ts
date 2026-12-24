// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";

/**
 * The shape of a page while it loads: the breadcrumb, title and subtitle above the first text lines, or only text
 * lines. Each box takes its final size so nothing moves when the page arrives.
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
      <div class="prose-skeleton" [class.only]="!heading()">
        @for (line of rows(); track line) {
          <div
            class="dsw-bar line"
            [class.dsw-bar-medium]="shortLast() && $last"
          ></div>
        }
      </div>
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

  protected readonly rows = computed(() =>
    Array.from({ length: this.lines() }, (_, i) => i),
  );
}
