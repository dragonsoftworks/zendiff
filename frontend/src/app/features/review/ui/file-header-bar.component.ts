import { DecimalPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatCheckboxModule } from "@angular/material/checkbox";
import { MatTooltipModule } from "@angular/material/tooltip";
import { IconComponent } from "../../../shared/ui/icon/icon.component";
import { ChangeKind } from "../data/file-content";
import { changeKindLabel, hasRenamePath, splitFilePath } from "./file-display";
import type { FileChangeDisplay } from "./file-display";

/** Header bar above the diff pane: file identity, stats, viewed toggle, and previous/next navigation. */
@Component({
  selector: "app-file-header-bar",
  imports: [
    DecimalPipe,
    IconComponent,
    MatButtonModule,
    MatCheckboxModule,
    MatTooltipModule,
  ],
  template: `
    <header
      class="file-header"
      i18n-aria-label="@@review.fileHeader.label"
      aria-label="Current file"
    >
      <div class="identity">
        @if (renameOldPath(); as oldPath) {
          <span class="file-path rename" [title]="fullTitle()">
            <span class="old-path">{{ oldPath }}</span>
            <span class="rename-arrow" aria-hidden="true">→</span>
            @if (parts().dir) {
              <span class="dir">{{ parts().dir }}</span>
            }
            <span class="name">{{ parts().name }}</span>
          </span>
        } @else {
          <span class="file-path" [title]="file().path">
            @if (parts().dir) {
              <span class="dir">{{ parts().dir }}</span>
            }
            <span class="name">{{ parts().name }}</span>
          </span>
        }

        @if (showKindBadge()) {
          <span
            class="kind-badge"
            [class.added]="file().kind === ChangeKind.ADD"
            [class.deleted]="file().kind === ChangeKind.DELETE"
            [class.renamed]="file().kind === ChangeKind.RENAME"
            >{{ kindLabel() }}</span
          >
        }

        @if (hasLineStats()) {
          <span class="line-stats">
            @if (added(); as addCount) {
              <span class="stat stat-add" [attr.aria-label]="addedAriaLabel()"
                >+{{ addCount | number }}</span
              >
            } @else if (added() === 0) {
              <span class="stat stat-add" [attr.aria-label]="addedAriaLabel()"
                >+{{ 0 | number }}</span
              >
            }
            @if (removed(); as removeCount) {
              <span
                class="stat stat-remove"
                [attr.aria-label]="removedAriaLabel()"
                >-{{ removeCount | number }}</span
              >
            } @else if (removed() === 0) {
              <span
                class="stat stat-remove"
                [attr.aria-label]="removedAriaLabel()"
                >-{{ 0 | number }}</span
              >
            }
          </span>
        }
      </div>

      <div class="actions">
        <mat-checkbox
          class="viewed-toggle"
          [checked]="viewed()"
          (change)="viewedChange.emit($event.checked)"
          i18n="@@review.fileHeader.viewed"
        >
          Viewed
        </mat-checkbox>

        <span class="divider" aria-hidden="true"></span>

        <div
          class="nav-group"
          role="group"
          i18n-aria-label="@@review.fileHeader.navLabel"
          aria-label="File navigation"
        >
          <button
            mat-button
            type="button"
            class="nav-btn"
            [disabled]="!canPrevious()"
            (click)="previous.emit()"
            [attr.aria-label]="previousLabel"
            [matTooltip]="previousLabel"
          >
            <svg appIcon name="chevron-up" [size]="14"></svg>
          </button>
          <button
            mat-button
            type="button"
            class="nav-btn"
            [disabled]="!canNext()"
            (click)="next.emit()"
            [attr.aria-label]="nextLabel"
            [matTooltip]="nextLabel"
          >
            <svg appIcon name="chevron-down" [size]="14"></svg>
          </button>
        </div>
      </div>
    </header>
  `,
  styleUrl: "./file-header-bar.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FileHeaderBarComponent {
  protected readonly nextLabel = $localize`:@@review.fileHeader.next:Next file (j)`;

  protected readonly previousLabel = $localize`:@@review.fileHeader.previous:Previous file (k)`;

  readonly file = input.required<FileChangeDisplay>();
  readonly added = input<number>();
  readonly removed = input<number>();
  readonly viewed = input(false);
  readonly canPrevious = input(true);
  readonly canNext = input(true);

  readonly viewedChange = output<boolean>();
  readonly previous = output<void>();
  readonly next = output<void>();

  protected readonly ChangeKind = ChangeKind;
  protected readonly parts = computed(() => splitFilePath(this.file().path));
  protected readonly renameOldPath = computed(() => hasRenamePath(this.file()));
  protected readonly fullTitle = computed(() => {
    const oldPath = this.renameOldPath();
    return oldPath !== undefined
      ? `${oldPath} → ${this.file().path}`
      : this.file().path;
  });
  protected readonly showKindBadge = computed(
    () => this.file().kind !== ChangeKind.MODIFY,
  );
  protected readonly kindLabel = computed(() =>
    changeKindLabel(this.file().kind),
  );
  protected readonly hasLineStats = computed(
    () => this.added() !== undefined || this.removed() !== undefined,
  );
  protected readonly addedAriaLabel = computed(() => {
    const count = this.added() ?? 0;
    return count === 1
      ? $localize`:@@review.fileHeader.added.one:1 line added`
      : $localize`:@@review.fileHeader.added:${count}:count: lines added`;
  });
  protected readonly removedAriaLabel = computed(() => {
    const count = this.removed() ?? 0;
    return count === 1
      ? $localize`:@@review.fileHeader.removed.one:1 line removed`
      : $localize`:@@review.fileHeader.removed:${count}:count: lines removed`;
  });
}
