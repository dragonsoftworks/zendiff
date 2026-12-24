// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  numberAttribute,
  output,
  signal,
} from "@angular/core";
import type { Subscription } from "rxjs";
import { ButtonDirective } from "../button/button";
import { IconComponent } from "../icon/icon.component";
import {
  DSW_FILE_UPLOAD,
  DswFileErrorKind,
  DswFileStatus,
} from "./file-drop.types";
import type { DswFileRejection, DswFileState } from "./file-drop.types";
import { runUpload } from "./file-upload";

export * from "./file-drop.types";

interface Entry {
  readonly id: number;
  readonly file: File;
  readonly previewUrl: string | null;
}

interface Row extends Entry {
  readonly size: string;
  readonly state: DswFileState;
}

const UNITS = ["B", "KB", "MB", "GB"];

/** A byte count as "12 KB" (1024 steps, one decimal under 10). */
export function formatFileSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit > 0 && value < 10 ? 1 : 0;
  return `${value.toFixed(digits)} ${UNITS[unit]}`;
}

/** True when `file` matches an `accept` list: `.png`, `image/*` or `image/png`, comma separated. */
export function fileAccepted(file: File, accept: string): boolean {
  const rules = accept
    .split(",")
    .map((rule) => rule.trim().toLowerCase())
    .filter((rule) => rule !== "");
  if (rules.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith(".")) return name.endsWith(rule);
    if (rule.endsWith("/*")) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

/**
 * A drop zone with a "Choose files" button (a native `input type=file` behind a keyboard button), validation
 * (`accept`, `multiple`, `maxSize` in bytes, `maxCount`), and a list of the accepted files with name, size, image
 * thumbnail, a progress bar, remove and retry. Transport-agnostic: it emits `filesAdded`, `removed` and `retry`, and
 * draws the `states` input (a map from the `File` to its state); a `DSW_FILE_UPLOAD` port, when provided, does the
 * transfer itself. Refused files come out of `rejected` and are listed in a polite live region.
 *
 *     <dsw-file-drop accept="image/*" multiple [maxSize]="5_000_000" [states]="states()" (filesAdded)="send($event)" />
 *
 * Thumbnails are object URLs, revoked when the file is removed and when the component is destroyed.
 */
@Component({
  selector: "dsw-file-drop",
  imports: [ButtonDirective, IconComponent],
  template: `
    <div class="add">
      <div
        class="zone"
        [class.over]="over()"
        [class.disabled]="disabled()"
        (dragenter)="dragOver($event)"
        (dragover)="dragOver($event)"
        (dragleave)="over.set(false)"
        (drop)="dropped($event)"
      >
        <span class="hint" i18n="@@dsw.file-drop.hint">Drop files here or</span>
        <button
          dswButton="secondary"
          type="button"
          [disabled]="disabled()"
          (click)="picker.click()"
        >
          <svg appIcon name="upload"></svg>
          <ng-container i18n="@@dsw.file-drop.choose"
            >Choose files</ng-container
          >
        </button>
        <input
          #picker
          class="picker"
          type="file"
          tabindex="-1"
          aria-hidden="true"
          [accept]="accept()"
          [multiple]="multiple()"
          [disabled]="disabled()"
          (change)="picked(picker)"
        />
      </div>
      <ul class="errors" aria-live="polite">
        @for (error of errors(); track error.id) {
          <li class="error">
            @switch (error.kind) {
              @case (kinds.Type) {
                <ng-container i18n="@@dsw.file-drop.error-type"
                  >{{ error.file.name }} is not an accepted file
                  type.</ng-container
                >
              }
              @case (kinds.Size) {
                <ng-container i18n="@@dsw.file-drop.error-size"
                  >{{ error.file.name }} is larger than
                  {{ maxSizeText() }}.</ng-container
                >
              }
              @case (kinds.Count) {
                <ng-container i18n="@@dsw.file-drop.error-count"
                  >{{ error.file.name }} was not added: at most
                  {{ maxCount() }} files.</ng-container
                >
              }
            }
          </li>
        }
      </ul>
    </div>
    @if (rows().length > 0) {
      <ul class="files">
        @for (row of rows(); track row.id) {
          <li class="file" [attr.data-status]="row.state.status">
            <span class="thumb">
              @if (row.previewUrl; as blobUrl) {
                <img [src]="blobUrl" alt="" width="36" height="36" />
              } @else {
                <svg appIcon name="file"></svg>
              }
            </span>
            <span class="name">{{ row.file.name }}</span>
            <span class="size">{{ row.size }}</span>
            @switch (row.state.status) {
              @case (statuses.Uploading) {
                <progress
                  class="bar"
                  max="100"
                  [value]="row.state.progress ?? 0"
                  [attr.aria-label]="row.file.name"
                ></progress>
              }
              @case (statuses.Done) {
                <span class="status ok" i18n="@@dsw.file-drop.done"
                  >Uploaded</span
                >
              }
              @case (statuses.Failed) {
                <span
                  class="status bad"
                  role="alert"
                  i18n="@@dsw.file-drop.failed"
                  >Upload failed</span
                >
                <button
                  dswButton="quiet"
                  type="button"
                  size="xs"
                  (click)="retryFile(row.file)"
                >
                  <ng-container i18n="@@dsw.file-drop.retry"
                    >Retry</ng-container
                  >
                </button>
              }
            }
            <button
              dswButton="quiet"
              icon
              type="button"
              size="xs"
              i18n-aria-label="@@dsw.file-drop.remove"
              aria-label="Remove file"
              (click)="remove(row.file)"
            >
              <svg appIcon name="x"></svg>
            </button>
          </li>
        }
      </ul>
    }
  `,
  styleUrl: "./file-drop.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FileDropComponent {
  /** The `accept` list: `.png`, `image/*`, `image/png`, comma separated. Empty accepts everything. */
  readonly accept = input("");
  /** Several files at once; without it a new file replaces the old one. */
  readonly multiple = input(false, { transform: booleanAttribute });
  /** The size limit per file in bytes; 0 means none. */
  readonly maxSize = input(0, { transform: numberAttribute });
  /** The count limit across the list; 0 means none. */
  readonly maxCount = input(0, { transform: numberAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  /** The transfer state per file, set by the app; files missing here are queued. */
  readonly states = input<ReadonlyMap<File, DswFileState>>(new Map());

  /** Files that passed validation and joined the list. */
  readonly filesAdded = output<File[]>();
  /** Files that failed validation, each with the reason. */
  readonly rejected = output<DswFileRejection[]>();
  /** A file taken off the list. */
  readonly removed = output<File>();
  /** The user asked to send a failed file again. */
  readonly retry = output<File>();

  protected readonly kinds = DswFileErrorKind;
  protected readonly statuses = DswFileStatus;
  protected readonly over = signal(false);
  protected readonly errors = signal<
    readonly (DswFileRejection & { id: number })[]
  >([]);

  private readonly entries = signal<readonly Entry[]>([]);
  private readonly own = signal<ReadonlyMap<File, DswFileState>>(new Map());
  private readonly port = inject(DSW_FILE_UPLOAD, { optional: true });
  private nextId = 0;
  private readonly runs = new Map<File, Subscription>();

  protected readonly maxSizeText = computed(() =>
    formatFileSize(this.maxSize()),
  );
  protected readonly rows = computed<Row[]>(() =>
    this.entries().map((entry) => ({
      ...entry,
      size: formatFileSize(entry.file.size),
      state: this.states().get(entry.file) ??
        this.own().get(entry.file) ?? { status: DswFileStatus.Queued },
    })),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const run of this.runs.values()) run.unsubscribe();
      for (const entry of this.entries()) this.revoke(entry);
    });
  }

  protected dragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.disabled()) this.over.set(true);
  }

  protected dropped(event: DragEvent): void {
    event.preventDefault();
    this.over.set(false);
    if (this.disabled()) return;
    this.add(Array.from(event.dataTransfer?.files ?? []));
  }

  protected picked(input: HTMLInputElement): void {
    this.add(Array.from(input.files ?? []));
    input.value = "";
  }

  protected remove(file: File): void {
    this.runs.get(file)?.unsubscribe();
    this.runs.delete(file);
    const entry = this.entries().find((e) => e.file === file);
    if (entry) this.revoke(entry);
    this.entries.update((all) => all.filter((e) => e.file !== file));
    this.removed.emit(file);
  }

  protected retryFile(file: File): void {
    this.retry.emit(file);
    this.start(file);
  }

  private add(files: File[]): void {
    const rejections: DswFileRejection[] = [];
    const accepted: File[] = [];
    const limit = this.multiple() ? this.maxCount() : 1;
    const kept = this.multiple() ? this.entries().length : 0;
    for (const file of files) {
      if (!fileAccepted(file, this.accept())) {
        rejections.push({ file, kind: DswFileErrorKind.Type });
      } else if (this.maxSize() > 0 && file.size > this.maxSize()) {
        rejections.push({ file, kind: DswFileErrorKind.Size });
      } else if (limit > 0 && kept + accepted.length >= limit) {
        rejections.push({ file, kind: DswFileErrorKind.Count });
      } else {
        accepted.push(file);
      }
    }
    this.errors.set(rejections.map((r) => ({ ...r, id: this.nextId++ })));
    if (rejections.length > 0) this.rejected.emit(rejections);
    if (accepted.length === 0) return;
    if (!this.multiple()) {
      for (const old of [...this.entries()]) this.remove(old.file);
    }
    const added = accepted.slice(0, this.multiple() ? undefined : 1);
    this.entries.update((all) => [
      ...all,
      ...added.map((file) => ({
        id: this.nextId++,
        file,
        previewUrl: this.preview(file),
      })),
    ]);
    this.filesAdded.emit(added);
    for (const file of added) this.start(file);
  }

  private start(file: File): void {
    const port = this.port;
    if (!port) return;
    this.runs.get(file)?.unsubscribe();
    const set = (state: DswFileState): void =>
      this.own.update((all) => new Map(all).set(file, state));
    this.runs.set(file, runUpload(port.upload(file), set));
  }

  private preview(file: File): string | null {
    return file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
  }

  private revoke(entry: Entry): void {
    if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
  }
}

export const DSW_FILE_DROP = [FileDropComponent] as const;
