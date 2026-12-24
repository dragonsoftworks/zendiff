import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { DocumentSkeletonComponent } from "../../../shared/dsw/document-skeleton/document-skeleton.component";

/** More lines than a tall window shows; the host clips the rest. */
const LINES = 48;

/** Calm placeholder for a diff that is loading: one column (unified) or two with a divider (split). */
@Component({
  selector: "app-diff-skeleton",
  imports: [DocumentSkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: "status",
    "aria-busy": "true",
    "[attr.aria-label]": "label",
    "[class.split]": "split()",
  },
  template: `
    @for (column of columns(); track column) {
      <div class="column">
        <dsw-document-skeleton shape="code" [heading]="false" [lines]="lines" />
      </div>
    }
  `,
  styleUrl: "./diff-skeleton.component.scss",
})
export class DiffSkeletonComponent {
  /** Two columns when true, one when false. */
  readonly split = input(true);

  protected readonly lines = LINES;
  protected readonly label = $localize`:@@review.diff.skeleton.label:Loading file`;

  protected readonly columns = computed((): readonly number[] =>
    this.split() ? [0, 1] : [0],
  );
}
