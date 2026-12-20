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
import { MatInputModule } from "@angular/material/input";
import { FileClass, isViewed } from "../data/changed-files";
import type {
  FileGroup,
  HeaderCounts,
  ViewedMarks,
} from "../data/changed-files";
import { ChangedFileRowComponent } from "./changed-file-row.component";
import { isApplePlatform } from "../../../shared/util/platform";
import { splitFilePath } from "./file-display";

/** The changed-files pane: filter field, counts, Overview entry and the grouped file rows. */
@Component({
  selector: "app-files-pane",
  imports: [ChangedFileRowComponent, MatInputModule],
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
  readonly overviewSelect = output<void>();
  readonly fileSelect = output<string>();

  protected readonly shortcut = isApplePlatform() ? "⌘K" : "Ctrl+K";
  protected readonly skeletonWidths = [58, 72, 44, 66, 52, 80, 40, 62, 48, 70];
  protected readonly FileClass = FileClass;
  protected readonly isViewed = isViewed;
  protected readonly nameOf = (path: string): string =>
    splitFilePath(path).name;

  /** File names listed more than once; only those rows show their folder. */
  protected readonly duplicateNames = computed(() => {
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    for (const group of this.groups()) {
      for (const file of group.files) {
        const name = splitFilePath(file.path).name;
        if (seen.has(name)) {
          duplicates.add(name);
        }
        seen.add(name);
      }
    }
    return duplicates;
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
            ".overview-row.selected, app-changed-file-row.selected",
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
