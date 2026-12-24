// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import type { Observable } from "rxjs";
import { InjectionToken } from "@angular/core";

/** Why a file was refused: wrong type, over the size limit, or beyond the count limit. */
export enum DswFileErrorKind {
  Type = "type",
  Size = "size",
  Count = "count",
}

/** A refused file and the reason. */
export interface DswFileRejection {
  readonly file: File;
  readonly kind: DswFileErrorKind;
}

/** Where a file is in its transfer. */
export enum DswFileStatus {
  Queued = "queued",
  Uploading = "uploading",
  Done = "done",
  Failed = "failed",
}

/** The transfer state of one file; `progress` is 0 to 100 and only drawn while uploading. */
export interface DswFileState {
  readonly status: DswFileStatus;
  readonly progress?: number;
}

/**
 * An optional upload port. `upload` emits progress (0 to 100), completes when the file is stored and errors when
 * it fails. When the app provides it, the component runs each accepted file through it; without it the component
 * only emits and shows the `states` input.
 */
export interface DswFileUploadPort {
  upload(file: File): Observable<number>;
}

export const DSW_FILE_UPLOAD = new InjectionToken<DswFileUploadPort>(
  "DSW_FILE_UPLOAD",
);
