import { DecimalPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { IconComponent } from "../../../shared/ui/icon/icon.component";
import { RenamedBadgeComponent } from "../../../shared/ui/renamed-badge.component";
import { isGenerated } from "../data/changed-files";
import { ChangeKind } from "../data/file-content";
import {
  changeKindIcon,
  changeKindLabel,
  hasRenamePath,
  splitFilePath,
} from "./file-display";
import type { FileChangeDisplay } from "./file-display";

/** One focusable row of the changed-files list (UI.md §4). */
@Component({
  selector: "app-changed-file-row",
  imports: [DecimalPipe, IconComponent, RenamedBadgeComponent],
  host: {
    role: "option",
    "[attr.aria-selected]": "selected()",
    "[attr.tabindex]": "tabIndex()",
    "[attr.data-kind]": "file().kind",
    "[class.selected]": "selected()",
    "[class.viewed]": "viewed()",
    "[class.generated]": "isDimmed()",
    "(click)": "onActivate()",
    "(keydown)": "onKeydown($event)",
  },
  template: `
    <div class="main-line">
      <svg
        appIcon
        [name]="kindIcon()"
        [size]="14"
        class="kind-icon"
        [class.added]="file().kind === ChangeKind.ADD"
        [class.deleted]="file().kind === ChangeKind.DELETE"
        [class.renamed]="file().kind === ChangeKind.RENAME"
        [label]="kindLabel()"
      ></svg>

      <span class="file-label" [title]="titleText()">
        <!-- Renames show the new name; the rename icon and the tooltip carry the old path. -->
        <span class="name">{{ parts().name }}</span>
        @if (showDir() && parts().dir) {
          <span class="dir">{{ parts().dir }}</span>
        }
      </span>

      @if (file().kind === ChangeKind.RENAME) {
        <app-renamed-badge />
      }

      <span class="indicators">
        @if (threadCount() > 0) {
          <span class="thread-badge" [attr.aria-label]="threadAriaLabel()">
            <svg appIcon name="message-square" [size]="12"></svg>
            <span>{{ threadCount() | number }}</span>
          </span>
        }
        @if (viewed()) {
          <svg
            appIcon
            name="check"
            [size]="14"
            class="viewed-mark"
            i18n-label="@@review.fileRow.viewed"
            label="Viewed"
          ></svg>
        }
      </span>
    </div>
  `,
  styleUrl: "./changed-file-row.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangedFileRowComponent {
  readonly file = input.required<FileChangeDisplay>();
  readonly selected = input(false);
  readonly viewed = input(false);
  readonly threadCount = input(0);
  readonly showDir = input(false);
  readonly generated = input<boolean>();
  readonly tabIndex = input(0);

  readonly activated = output<void>();

  protected readonly ChangeKind = ChangeKind;
  protected readonly parts = computed(() => splitFilePath(this.file().path));
  protected readonly kindIcon = computed(() =>
    changeKindIcon(this.file().kind),
  );
  protected readonly kindLabel = computed(() =>
    changeKindLabel(this.file().kind),
  );
  protected readonly renameOldPath = computed(() => hasRenamePath(this.file()));
  protected readonly titleText = computed(() => {
    const oldPath = this.renameOldPath();
    return oldPath !== undefined
      ? `${oldPath} → ${this.file().path}`
      : this.file().path;
  });
  protected readonly isDimmed = computed(
    () => this.generated() ?? isGenerated(this.file().path),
  );
  protected readonly threadAriaLabel = computed(() => {
    const count = this.threadCount();
    return count === 1
      ? $localize`:@@review.fileRow.threads.one:1 thread`
      : $localize`:@@review.fileRow.threads:${count}:count: threads`;
  });

  protected onActivate(): void {
    this.activated.emit();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      this.activated.emit();
    }
  }
}
