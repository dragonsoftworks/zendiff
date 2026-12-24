// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import type { Observable, Subscription } from "rxjs";
import { DswFileStatus } from "./file-drop.types";
import type { DswFileState } from "./file-drop.types";

/** Runs one upload through a port's progress stream and reports each state; returns the subscription to cancel it. */
export function runUpload(
  stream: Observable<number>,
  report: (state: DswFileState) => void,
): Subscription {
  report({ status: DswFileStatus.Uploading, progress: 0 });
  return stream.subscribe({
    next: (progress) => report({ status: DswFileStatus.Uploading, progress }),
    error: () => report({ status: DswFileStatus.Failed }),
    complete: () => report({ status: DswFileStatus.Done, progress: 100 }),
  });
}
