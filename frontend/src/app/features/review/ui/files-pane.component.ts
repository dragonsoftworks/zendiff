import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
} from "@angular/core";
import { EyebrowDirective } from "../../../shared/dsw/eyebrow/eyebrow";
import { DswInputDirective } from "../../../shared/dsw/form-field/form-field.component";
import { KbdDirective } from "../../../shared/dsw/kbd/kbd";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
import { DSW_LIST } from "../../../shared/dsw/list/list.component";
import { RowSkeletonComponent } from "../../../shared/dsw/row-skeleton/row-skeleton.component";
import { FileClass, isViewed } from "../data/review-ui.facade";
import type {
  FileChange,
  FileGroup,
  HeaderCounts,
  ViewedMarks,
} from "../data/review-ui.facade";
import { ChangedFileRowComponent } from "./changed-file-row.component";
import { isApplePlatform } from "../../../shared/util/platform";
import { splitFilePath } from "./file-display";

/** The changed-files pane: filter field, counts, Overview entry and the grouped file rows. */
@Component({
  selector: "app-files-pane",
  imports: [
    ChangedFileRowComponent,
    DSW_LAYOUT,
    DSW_LIST,
    DswInputDirective,
    EyebrowDirective,
    KbdDirective,
    RowSkeletonComponent,
  ],
  templateUrl: "./files-pane.component.html",
  styleUrl: "./files-pane.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilesPaneComponent {
  readonly filterText = input.required<string>();
  readonly counts = input.required<HeaderCounts>();
  /** True while the pull request loads: the counts and list give way to a skeleton. */
  readonly loading = input(false);
  readonly skippedFiles = input(0);
  readonly overviewAvailable = input(false);
  readonly overviewSelected = input(false);
  readonly groups = input.required<readonly FileGroup[]>();
  readonly selectedPath = input<string | undefined>(undefined);
  readonly viewed = input.required<ViewedMarks>();
  readonly threadCounts = input.required<ReadonlyMap<string, number>>();

  readonly filterChange = output<string>();
  readonly overviewSelect = output();
  readonly fileSelect = output<string>();

  protected readonly shortcut = isApplePlatform() ? "⌘K" : "Ctrl+K";
  protected readonly FileClass = FileClass;

  /** The groups with each row's display state, so moving the selection only changes `selected`. */
  protected readonly rowGroups = computed<readonly FileRowGroup[]>(() => {
    const groups = this.groups();
    const viewed = this.viewed();
    const threadCounts = this.threadCounts();
    const named = groups.map((group) =>
      group.files.map((file) => ({
        file,
        name: splitFilePath(file.path).name,
      })),
    );
    const duplicates = duplicateNames(named.flat().map((row) => row.name));
    return groups.map((group, i) => ({
      id: group.id,
      rows: (named[i] ?? []).map(({ file, name }) => ({
        file,
        name,
        showDir: duplicates.has(name),
        viewed: isViewed(file, viewed),
        threadCount: threadCounts.get(file.path) ?? 0,
      })),
    }));
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Focuses the filter field. */
  focusFilter(): void {
    this.host.nativeElement
      .querySelector<HTMLInputElement>("input.files-filter")
      ?.focus();
  }

  /** Focuses the selected list item once it has rendered, so keys reach the list. */
  focusSelected(): void {
    afterNextRender(
      () => {
        this.host.nativeElement
          .querySelector<HTMLElement>(
            ".overview-row.selected, app-changed-file-row .file-row.dsw-list-item-selected",
          )
          ?.focus();
      },
      { injector: this.injector },
    );
  }

  /** True while the filter field has focus. */
  filterFocused(): boolean {
    return document.activeElement?.matches("input.files-filter") === true;
  }

  protected onFilter(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.filterChange.emit(event.target.value);
    }
  }
}

/** One file row of the pane with its display state. */
interface FileRow {
  readonly file: FileChange;
  readonly name: string;
  /** The name is listed more than once, so the row shows its folder. */
  readonly showDir: boolean;
  readonly viewed: boolean;
  readonly threadCount: number;
}

interface FileRowGroup {
  readonly id: FileClass;
  readonly rows: readonly FileRow[];
}

/** Names that occur more than once. */
function duplicateNames(names: readonly string[]): ReadonlySet<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) {
      duplicates.add(name);
    }
    seen.add(name);
  }
  return duplicates;
}
