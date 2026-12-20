/** Pure helpers of the review screen state (UI.md section 4, PRD FR-9..FR-12). Framework-free. */
import { currentObjectId } from "./changed-files";
import type { FileChange, FileGroup } from "./changed-files";
import type { ReviewDecision } from "../../../api";
import type { PullRequestDetailResponse } from "../../../api";
import { errorText } from "../../../shared/util/error-text";
import { WriteKind } from "./review-writes";
import type { WriteFailure } from "./review-writes";
import { AnchorKind, Side, ThreadStatus, isThreadActive } from "./threads";
import type {
  CommentThreadView,
  CommentView,
  Identity,
  ThreadAnchor,
} from "./threads";
import { AnchorSide, PlacementKind } from "./thread-anchoring";
import type { AnchoredThread, Placement } from "./thread-anchoring";

/** How the diff is laid out (the page maps it to the editor's mode). */
export enum ViewMode {
  Unified = "unified",
  Split = "split",
}

/** What the diff pane shows: the PR overview or one file. */
export enum EntryKind {
  Overview = "overview",
  File = "file",
}

export type SelectedEntry =
  | { readonly kind: EntryKind.Overview }
  | { readonly kind: EntryKind.File; readonly path: string };

export const OVERVIEW: SelectedEntry = { kind: EntryKind.Overview };

/** Where a file's two sides stand. */
export enum ContentStatus {
  Loading = "loading",
  Ready = "ready",
  Binary = "binary",
  TooLarge = "too-large",
  Failed = "failed",
}

/** Draft keys of the drafts API: `pr`, `file:<path>:<side>:<line>`, `reply:<threadId>`. */
export const PR_DRAFT_KEY = "pr";

export function fileDraftKey(
  path: string,
  side: AnchorSide,
  line: number,
): string {
  return `file:${path}:${side}:${line}`;
}

export function replyDraftKey(threadId: string): string {
  return `reply:${threadId}`;
}

export const isPrLevel = (thread: CommentThreadView): boolean =>
  thread.anchor.kind === AnchorKind.PULL_REQUEST;

/** The Overview is selected by default when the PR has a description or PR-level threads. */
export function hasOverview(
  description: string,
  threads: readonly CommentThreadView[],
): boolean {
  return description.trim() !== "" || threads.some(isPrLevel);
}

export function defaultEntry(
  overview: boolean,
  firstPath: string | undefined,
): SelectedEntry {
  return overview || firstPath === undefined
    ? OVERVIEW
    : { kind: EntryKind.File, path: firstPath };
}

/** Files in display order (group by group). */
export function flatten(groups: readonly FileGroup[]): readonly FileChange[] {
  return groups.flatMap((g) => g.files);
}

/** The file after `path` in display order, or undefined at the end. */
export function nextAfter(
  groups: readonly FileGroup[],
  path: string,
): FileChange | undefined {
  const files = flatten(groups);
  const at = files.findIndex((f) => f.path === path);
  return at < 0 ? undefined : files[at + 1];
}

/** Viewed marks as the API reports them: the listed paths are viewed at their current object id. */
export function viewedMarks(
  files: readonly FileChange[],
  viewedPaths: readonly string[],
): Map<string, string> {
  const wanted = new Set(viewedPaths);
  const out = new Map<string, string>();
  for (const file of files) {
    const id = currentObjectId(file);
    if (wanted.has(file.path) && id !== undefined) out.set(file.path, id);
  }
  return out;
}

export function replaceThread(
  threads: readonly CommentThreadView[],
  id: string,
  next: CommentThreadView | undefined,
): CommentThreadView[] {
  return threads.flatMap((t) =>
    t.id !== id ? [t] : next === undefined ? [] : [next],
  );
}

export function mapThread(
  threads: readonly CommentThreadView[],
  id: string,
  update: (thread: CommentThreadView) => CommentThreadView,
): CommentThreadView[] {
  return threads.map((t) => (t.id === id ? update(t) : t));
}

/** `thread` with `comment` swapped for `next` (dropped when `next` is undefined). */
export function replaceComment(
  thread: CommentThreadView,
  commentId: string,
  next: CommentView | undefined,
): CommentThreadView {
  const comments = thread.comments.flatMap((c) =>
    c.id !== commentId ? [c] : next === undefined ? [] : [next],
  );
  return { ...thread, comments };
}

/** Threads of one file that are line-anchored on `side`, ready for placement. */
export function lineThreads(
  threads: readonly CommentThreadView[],
  path: string,
): CommentThreadView[] {
  return threads.filter(
    (t) =>
      t.anchor.kind === AnchorKind.LINE &&
      t.anchor.path === path &&
      t.anchor.side !== undefined &&
      t.anchor.startLine !== undefined,
  );
}

export function sideOf(thread: CommentThreadView): AnchorSide {
  return thread.anchor.side === Side.LEFT ? AnchorSide.Left : AnchorSide.Right;
}

export function anchorOf(thread: CommentThreadView): {
  readonly side: AnchorSide;
  readonly startLine: number;
  readonly endLine: number;
} {
  const start = thread.anchor.startLine ?? 1;
  return {
    side: sideOf(thread),
    startLine: start,
    endLine: thread.anchor.endLine ?? start,
  };
}

/** A thread paired with where it sits on the latest revision, for the diff editor. */
export function anchored(
  thread: CommentThreadView,
  placement: Placement,
  revision: string,
): AnchoredThread {
  const a = anchorOf(thread);
  return {
    thread: {
      threadId: thread.id,
      file: thread.anchor.path ?? "",
      side: a.side,
      startLine: a.startLine,
      endLine: a.endLine,
      revision,
    },
    placement,
  };
}

export const placedAt = (thread: CommentThreadView): Placement => ({
  kind: PlacementKind.Placed,
  anchor: anchorOf(thread),
});

/** A new thread: where it goes, the draft key its text is kept under, and the text. */
export interface NewThreadSpec {
  readonly anchor: ThreadAnchor;
  readonly draftKey: string;
  readonly body: string;
}

/** `map` with `key` set to `value`; a blank value removes the key. */
export function withEntry(
  map: ReadonlyMap<string, string>,
  key: string,
  value: string,
): Map<string, string> {
  const next = new Map(map);
  if (value === "") next.delete(key);
  else next.set(key, value);
  return next;
}

/** The pull request with my decision set, or cleared when `decision` is undefined. */
export function withDecision(
  detail: PullRequestDetailResponse | undefined,
  decision: ReviewDecision | undefined,
): PullRequestDetailResponse | undefined {
  if (detail === undefined) return detail;
  const { myDecision: _old, ...rest } = detail;
  return decision === undefined ? rest : { ...rest, myDecision: decision };
}

const ME: Identity = {
  id: "",
  displayName: $localize`:@@review.page.me:You`,
  isGroup: false,
};

/** My comment as shown before the provider confirms it. */
export function pendingComment(
  id: string,
  body: string,
  nowMs: number,
  parentId?: string,
): CommentView {
  const now = new Date(nowMs).toISOString();
  return {
    id,
    author: ME,
    body,
    createdAt: now,
    updatedAt: now,
    system: false,
    ...(parentId !== undefined ? { parentId } : {}),
  };
}

/** My new thread as shown before the provider confirms it. */
export function pendingThread(
  id: string,
  spec: NewThreadSpec,
  nowMs: number,
  revisionId: string | undefined,
): CommentThreadView {
  const comment = pendingComment(`${id}:comment`, spec.body, nowMs);
  return {
    id,
    anchor: spec.anchor,
    status: ThreadStatus.OPEN,
    resolvable: true,
    comments: [comment],
    updatedAt: comment.createdAt,
    pending: true,
    ...(revisionId !== undefined ? { revisionId } : {}),
  };
}

const THREAD_WRITES: ReadonlySet<WriteKind> = new Set([
  WriteKind.Reply,
  WriteKind.Status,
]);

/** Threads with the reason of a failed reply or status change on `error`. */
export function withFailures(
  threads: readonly CommentThreadView[],
  failures: readonly WriteFailure[],
): CommentThreadView[] {
  const failed = failures.filter((f) => THREAD_WRITES.has(f.kind));
  if (failed.length === 0) return [...threads];
  return threads.map((t) => {
    const e = failed.find((f) => f.subject === t.id)?.error;
    return e === undefined
      ? t
      : {
          ...t,
          error: errorText(e.code, e.message, e.requiredScopes),
          errorTokenUrl: e.tokenPageUrl,
        };
  });
}

/** Open-thread count per file path. */
export function activeThreadCounts(
  threads: readonly CommentThreadView[],
): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const t of threads) {
    const path = t.anchor.path;
    if (path !== undefined && isThreadActive(t)) {
      counts.set(path, (counts.get(path) ?? 0) + 1);
    }
  }
  return counts;
}
