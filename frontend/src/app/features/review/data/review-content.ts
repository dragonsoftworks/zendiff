/** File content for the diff pane: refs, an in-memory cache by object id, and the combined state. Framework-free. */
import { ChangeKind, FileContentKind } from "../../../api";
import type { FileContentResponse, RevisionResponse } from "../../../api";
import type { FileChange } from "./changed-files";
import type { AppError } from "../../../shared/util/app-error";
import { ContentStatus } from "./review-page.model";

/** One side of a file at a commit; `objectId` is preferred by the backend when present. */
export interface ContentRef {
  readonly path: string;
  readonly commit: string;
  readonly objectId?: string | undefined;
}

export interface ContentPair {
  readonly original?: ContentRef | undefined;
  readonly modified?: ContentRef | undefined;
}

/** What the diff pane renders for the selected file. */
export interface FileView {
  readonly path: string;
  /** Identifies the content (path and object ids): the diff editor's model cache key. */
  readonly key: string;
  readonly status: ContentStatus;
  /** Why the load failed, when `status` is Failed. */
  readonly error?: AppError | undefined;
  readonly original: string;
  readonly modified: string;
  readonly sizeBytes: number;
  readonly lineCount: number;
}

export const loadingView = (path: string): FileView => ({
  path,
  key: path,
  status: ContentStatus.Loading,
  original: "",
  modified: "",
  sizeBytes: 0,
  lineCount: 0,
});

export const failedView = (path: string, error?: AppError): FileView => ({
  ...loadingView(path),
  status: ContentStatus.Failed,
  error,
});

/** Original at the base, modified at the head of `revision`; none for the side an add or delete lacks. */
export function contentRefs(
  file: FileChange,
  revision: RevisionResponse,
): ContentPair {
  return {
    original:
      file.kind === ChangeKind.ADD
        ? undefined
        : {
            path: file.oldPath ?? file.path,
            commit: revision.baseSha,
            objectId: file.oldObjectId,
          },
    modified:
      file.kind === ChangeKind.DELETE
        ? undefined
        : {
            path: file.path,
            commit: revision.headSha,
            objectId: file.newObjectId,
          },
  };
}

const keyOf = (ref: ContentRef): string =>
  ref.objectId?.toLowerCase() ?? `${ref.commit}:${ref.path}`;

/** Fetched content kept for the life of the screen, by object id (or commit and path). */
export interface ContentCache {
  /** True once a fetch for the content has started (it may still be in flight). */
  has(ref: ContentRef): boolean;
  /** True when the content has arrived and can be shown without waiting. */
  ready(ref: ContentRef): boolean;
  /** The cached content, or one fetch (shared by concurrent callers). `full` always refetches. */
  load(ref: ContentRef, full?: boolean): Promise<FileContentResponse>;
}

/** Most contents kept at once; the least recently used one is dropped beyond it. */
export const MAX_CACHED_CONTENTS = 200;

export function createContentCache(
  fetchOne: (ref: ContentRef, full: boolean) => Promise<FileContentResponse>,
  maxEntries: number = MAX_CACHED_CONTENTS,
): ContentCache {
  const entries = new Map<string, Promise<FileContentResponse>>();
  const arrived = new Set<string>();
  return {
    has: (ref) => entries.has(keyOf(ref)),
    ready: (ref) => arrived.has(keyOf(ref)),
    load(ref, full = false) {
      const key = keyOf(ref);
      const cached = entries.get(key);
      if (cached !== undefined && !full) {
        entries.delete(key);
        entries.set(key, cached);
        return cached;
      }
      const pending = fetchOne(ref, full);
      entries.delete(key);
      entries.set(key, pending);
      arrived.delete(key);
      for (const oldest of entries.keys()) {
        if (entries.size <= maxEntries) break;
        entries.delete(oldest);
        arrived.delete(oldest);
      }
      pending.then(
        () => {
          if (entries.get(key) === pending) arrived.add(key);
        },
        () => {
          if (entries.get(key) === pending) entries.delete(key);
        },
      );
      return pending;
    },
  };
}

/** The pane state from both sides: binary or too large wins over ready. */
export function combine(
  path: string,
  original: FileContentResponse | undefined,
  modified: FileContentResponse | undefined,
  key: string = path,
): FileView {
  const sides = [original, modified].filter((s) => s !== undefined);
  const kinds = new Set(sides.map((s) => s.kind));
  const status = kinds.has(FileContentKind.BINARY)
    ? ContentStatus.Binary
    : kinds.has(FileContentKind.TOO_LARGE)
      ? ContentStatus.TooLarge
      : ContentStatus.Ready;
  return {
    path,
    key,
    status,
    original: original?.text ?? "",
    modified: modified?.text ?? "",
    sizeBytes: sides.reduce((sum, s) => sum + s.sizeBytes, 0),
    lineCount: sides.reduce((most, s) => Math.max(most, s.lineCount), 0),
  };
}
