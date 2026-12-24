import { DecimalPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { DSW_LIST } from "../../../shared/dsw/list/list.component";
import { DSW_ICON } from "../../../shared/dsw/icon/icon.component";
import { ChangeKind, isGenerated } from "../data/review-ui.facade";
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
  imports: [DecimalPipe, DSW_ICON, DSW_LIST],
  host: {
    // The list cannot see a row inside this component, so the host is its list item.
    role: "listitem",
    "[attr.aria-selected]": "selected()",
    "[attr.data-kind]": "file().kind",
    "[class.viewed]": "viewed()",
    "[class.generated]": "isDimmed()",
    "(click)": "onActivate()",
  },
  template: `
    <button
      dswListItem
      [value]="file().path"
      type="button"
      class="file-row"
      [selected]="selected()"
      [attr.tabindex]="tabIndex()"
      [attr.aria-current]="selected() ? 'true' : null"
    >
      <svg
        dswListLeading
        appIcon
        [name]="kindIcon()"
        size="sm"
        class="kind-icon"
        [class.added]="file().kind === ChangeKind.ADD"
        [class.deleted]="file().kind === ChangeKind.DELETE"
        [label]="kindLabel()"
      ></svg>

      <span dswListTitle class="file-label" [title]="titleText()">
        <!-- Renames show the new name; the rename icon and the tooltip carry the old path. -->
        <span class="name">{{ parts().name }}</span>
      </span>
      @if (showDir() && parts().dir) {
        <span dswListMeta class="dir">{{ parts().dir }}</span>
      }

      @if (threadCount() > 0) {
        <span
          dswListTrailing
          dswIconText
          class="thread-badge"
          [attr.aria-label]="threadAriaLabel()"
        >
          <svg appIcon name="message-square" size="xs"></svg>
          <span>{{ threadCount() | number }}</span>
        </span>
      }
      @if (viewed()) {
        <svg
          dswListTrailing
          appIcon
          name="check"
          size="sm"
          class="viewed-mark"
          i18n-label="@@review.fileRow.viewed"
          label="Viewed"
        ></svg>
      }
    </button>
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

  readonly activated = output();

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
    return oldPath === undefined
      ? this.file().path
      : `${oldPath} → ${this.file().path}`;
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
}
