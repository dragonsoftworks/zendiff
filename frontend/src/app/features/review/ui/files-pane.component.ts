import {
  ChangeDetectionStrategy,
  Component,
  computed,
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

  protected onFilter(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.filterChange.emit(event.target.value);
    }
  }
}
