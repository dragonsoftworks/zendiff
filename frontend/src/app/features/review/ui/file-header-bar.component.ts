import { DecimalPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { MatCheckboxModule } from "@angular/material/checkbox";
import { MatTooltipModule } from "@angular/material/tooltip";
import { ButtonDirective } from "../../../shared/dsw/button/button";
import { DSW_ICON } from "../../../shared/dsw/icon/icon.component";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
import { DswTagComponent } from "../../../shared/dsw/tag/tag.component";
import { TruncateDirective } from "../../../shared/dsw/truncate/truncate";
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
    ButtonDirective,
    DecimalPipe,
    DSW_ICON,
    DSW_LAYOUT,
    DswTagComponent,
    MatCheckboxModule,
    MatTooltipModule,
    RenamedBadgeComponent,
    TruncateDirective,
  ],
  template: `
    <header
      class="file-header"
      dswCluster
      nowrap
      gap="card"
      i18n-aria-label="@@review.fileHeader.label"
      aria-label="Current file"
    >
      <div dswCluster dswClusterFill nowrap gap="label">
        @if (renameParts(); as r) {
          <span
            class="file-path rename"
            dswCluster
            nowrap
            gap="none"
            align="baseline"
            [title]="fullTitle()"
          >
            @if (r.prefix) {
              <span class="shared-prefix" dswTruncate>{{ r.prefix }}</span>
            }
            <span class="rename-core"
              >{{ "{" }}<span class="old-path">{{ r.oldMid }}</span>
              <span class="rename-arrow" aria-hidden="true">→</span>
              <strong class="new-path">{{ r.newMid }}</strong>{{ "}"
              }}{{ r.suffix }}</span
            >
          </span>
        } @else {
          <span
            class="file-path"
            dswCluster
            nowrap
            gap="none"
            align="baseline"
            [title]="file().path"
          >
            @if (parts().dir) {
              <span class="dir" dswTruncate>{{ parts().dir }}</span>
            }
            <strong class="name">{{ parts().name }}</strong>
          </span>
        }

        @if (showKindBadge()) {
          @if (file().kind === ChangeKind.RENAME) {
            <app-renamed-badge />
          } @else {
            <dsw-tag
              class="kind-badge"
              [tone]="file().kind === ChangeKind.ADD ? 'success' : 'danger'"
              >{{ kindLabel() }}</dsw-tag
            >
          }
        }
      </div>

      <div dswCluster nowrap gap="label">
        <!-- The actions sit at the end, so counts that arrive grow leftwards and Viewed never moves. -->
        <span
          class="line-stats"
          dswCluster
          nowrap
          gap="label"
          justify="end"
          [attr.aria-label]="stats() ? statsAriaLabel() : null"
        >
          @if (stats(); as counts) {
            <span class="stat-add" aria-hidden="true"
              >+{{ counts.added | number }}</span
            >
            <span class="stat-remove" aria-hidden="true"
              >−{{ counts.removed | number }}</span
            >
          }
        </span>
        <mat-checkbox
          [checked]="viewed()"
          (change)="viewedChange.emit($event.checked)"
          i18n="@@review.fileHeader.viewed"
        >
          Viewed
        </mat-checkbox>

        <div
          dswCluster
          nowrap
          gap="none"
          role="group"
          i18n-aria-label="@@review.fileHeader.navLabel"
          aria-label="File navigation"
        >
          <button
            dswButton="quiet"
            icon
            type="button"
            class="nav-btn"
            [disabled]="!canPrevious()"
            (click)="previous.emit()"
            [attr.aria-label]="previousLabel"
            [matTooltip]="previousLabel"
          >
            <svg appIcon name="chevron-up"></svg>
          </button>
          <button
            dswButton="quiet"
            icon
            type="button"
            class="nav-btn"
            [disabled]="!canNext()"
            (click)="next.emit()"
            [attr.aria-label]="nextLabel"
            [matTooltip]="nextLabel"
          >
            <svg appIcon name="chevron-down"></svg>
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
