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
import { RenamedBadgeComponent } from "../../../shared/ui/renamed-badge.component";
import { ChangeKind } from "../data/review-ui.facade";
import {
  changeKindLabel,
  hasRenamePath,
  renamePathParts,
  renamePathText,
  splitFilePath,
} from "./file-display";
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
    RenamedBadgeComponent,
  ],
  template: `
    <header
      class="file-header"
      i18n-aria-label="@@review.fileHeader.label"
      aria-label="Current file"
    >
      <div class="identity">
        @if (renameParts(); as r) {
          <span class="file-path rename" [title]="fullTitle()">
            @if (r.prefix) {
              <span class="shared-prefix">{{ r.prefix }}</span>
            }
            <span class="rename-core"
              >{{ "{" }}<span class="old-path">{{ r.oldMid }}</span>
              <span class="rename-arrow" aria-hidden="true">→</span>
              <span class="new-path">{{ r.newMid }}</span>{{ "}"
              }}{{ r.suffix }}</span
            >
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
          @if (file().kind === ChangeKind.RENAME) {
            <app-renamed-badge />
          } @else {
            <span
              class="kind-badge"
              [class.added]="file().kind === ChangeKind.ADD"
              [class.deleted]="file().kind === ChangeKind.DELETE"
              >{{ kindLabel() }}</span
            >
          }
        }
      </div>

      <div class="actions">
        <!-- The slot keeps its width while counts load, so Viewed never moves. -->
        <span
          class="line-stats"
          [attr.aria-label]="stats() ? statsAriaLabel() : null"
        >
          @if (stats(); as counts) {
            <span class="stat stat-add" aria-hidden="true"
              >+{{ counts.added | number }}</span
            >
            <span class="stat stat-remove" aria-hidden="true"
              >−{{ counts.removed | number }}</span
            >
          }
        </span>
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
          <!-- dsw-exception: nav button kept for v1.2.0 26px width and Material enabled/disabled color -->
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
          <!-- dsw-exception: nav button kept for v1.2.0 26px width and Material enabled/disabled color -->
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
  /** Lines added and removed in the open file; undefined hides the stats. */
  readonly stats = input<{ added: number; removed: number }>();
  readonly viewed = input(false);
  readonly canPrevious = input(true);
  readonly canNext = input(true);

  readonly viewedChange = output<boolean>();
  readonly previous = output();
  readonly next = output();

  protected readonly ChangeKind = ChangeKind;
  protected readonly parts = computed(() => splitFilePath(this.file().path));
  protected readonly renameParts = computed(() => {
    const oldPath = hasRenamePath(this.file());
    return oldPath === undefined
      ? undefined
      : renamePathParts(oldPath, this.file().path);
  });
  protected readonly fullTitle = computed(() => {
    const oldPath = hasRenamePath(this.file());
    return oldPath === undefined
      ? this.file().path
      : renamePathText(oldPath, this.file().path);
  });
  protected readonly showKindBadge = computed(
    () => this.file().kind !== ChangeKind.MODIFY,
  );
  protected readonly kindLabel = computed(() =>
    changeKindLabel(this.file().kind),
  );
  protected readonly statsAriaLabel = computed(() => {
    const counts = this.stats();
    return $localize`:@@review.file.stats:Lines added: ${counts?.added ?? 0}:added:, removed: ${counts?.removed ?? 0}:removed:`;
  });
}
