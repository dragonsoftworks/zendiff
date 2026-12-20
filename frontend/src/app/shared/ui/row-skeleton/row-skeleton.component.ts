import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";

/** Calm placeholder for a list that is loading: rows of a title bar over a shorter meta bar, at the final row height so nothing shifts when content lands. */
@Component({
  selector: "app-row-skeleton",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "aria-busy": "true", class: "dsw-skeleton" },
  template: `
    @for (n of rows(); track n) {
      <div class="row" [style.height.px]="rowHeight()">
        <span class="dsw-bar" [style.width.%]="titleWidth()"></span>
        <span class="dsw-bar" [style.width.%]="metaWidth()"></span>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      flex: 1;
      overflow: hidden;
    }
    .row {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: flex-start;
      gap: 6px;
      box-sizing: border-box;
      padding: 4px 8px 4px 14px;
    }
  `,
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
