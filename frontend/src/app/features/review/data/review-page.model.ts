import { formatNumber } from "@angular/common";
/** Pure helpers of the review screen state (UI.md section 4, PRD FR-9..FR-12). Framework-free. */
import { currentObjectId } from "./changed-files";
import type { FileChange, FileGroup } from "./changed-files";
import { PullRequestState, ReviewDecision } from "../../../api";
import type { PullRequestDetailResponse, Reviewer } from "../../../api";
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
import { PlacementKind } from "./thread-anchoring";
import type { AnchoredThread, Placement } from "./thread-anchoring";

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

export function fileDraftKey(path: string, side: Side, line: number): string {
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

/** Files to warm after `path` opens: those after it in display order, then the ones before it. */
export function prefetchOrder(
  groups: readonly FileGroup[],
  path: string,
): readonly FileChange[] {
  const files = flatten(groups);
  const at = files.findIndex((f) => f.path === path);
  if (at < 0) return [];
  return [...files.slice(at + 1), ...files.slice(0, at)];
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
    t.id === id ? (next === undefined ? [] : [next]) : [t],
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
    c.id === commentId ? (next === undefined ? [] : [next]) : [c],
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

export function sideOf(thread: CommentThreadView): Side {
  return thread.anchor.side === Side.LEFT ? Side.LEFT : Side.RIGHT;
}

export function anchorOf(thread: CommentThreadView): {
  readonly side: Side;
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

/** `map` without `key`. */
export function without(
  map: ReadonlyMap<string, string>,
  key: string,
): Map<string, string> {
  const next = new Map(map);
  next.delete(key);
  return next;
}

/** The pull request with my decision set, or cleared when `decision` is undefined. */
export function withDecision(
  detail: PullRequestDetailResponse | undefined,
  decision: ReviewDecision | undefined,
): PullRequestDetailResponse | undefined {
  if (detail === undefined) return detail;
  const rest = { ...detail };
  delete rest.myDecision;
  return decision === undefined ? rest : { ...rest, myDecision: decision };
}

const ME: Identity = {
  id: "",
  displayName: $localize`:@@review.me:You`,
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
    ...(parentId === undefined ? {} : { parentId }),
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
    ...(revisionId === undefined ? {} : { revisionId }),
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

function pullRequestStatusLabel(
  pullRequest: Pick<PullRequestDetailResponse, "state" | "draft">,
): string | undefined {
  switch (pullRequest.state) {
    case PullRequestState.MERGED:
      return $localize`:@@review.footer.status.merged:Merged`;
    case PullRequestState.CLOSED:
      return $localize`:@@review.footer.status.closed:Closed`;
    case PullRequestState.OPEN:
      return pullRequest.draft ? $localize`:@@review.draft:Draft` : undefined;
    default: {
      const exhaustive: never = pullRequest.state;
      return exhaustive;
    }
  }
}

/**
 * Formats the review screen footer summary (e.g. `Draft · 3 open threads · 1 resolved`).
 * A plain open pull request has no status part; Draft, Merged and Closed do.
 */
export function reviewFooterSummary(
  pullRequest: Pick<PullRequestDetailResponse, "state" | "draft"> | undefined,
  counts: { readonly active: number; readonly resolved: number },
  locale: string,
): string {
  if (pullRequest === undefined) return "";
  const parts: string[] = [];
  const status = pullRequestStatusLabel(pullRequest);
  if (status !== undefined) parts.push(status);
  if (counts.active > 0) {
    const count = formatNumber(counts.active, locale);
    parts.push(
      counts.active === 1
        ? $localize`:@@review.footer.threads.open.one:1 open thread`
        : $localize`:@@review.footer.threads.open:${count}:count: open threads`,
    );
  }
  if (counts.resolved > 0) {
    const count = formatNumber(counts.resolved, locale);
    parts.push(
      counts.resolved === 1
        ? $localize`:@@review.footer.threads.resolved.one:1 resolved`
        : $localize`:@@review.footer.threads.resolved:${count}:count: resolved`,
    );
  }
  return parts.join(" · ");
}

/** Sort rank of a reviewer's vote: reject, wait, suggestions, approve, then no vote. */
function voteRank(decision: ReviewDecision): number {
  switch (decision) {
    case ReviewDecision.REJECT:
      return 0;
    case ReviewDecision.WAIT:
      return 1;
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return 2;
    case ReviewDecision.APPROVE:
      return 3;
    case ReviewDecision.COMMENT:
    case ReviewDecision.RESET:
      return 4;
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

/** Header order of reviewers: required first, then by vote, then by name. */
export function orderReviewers(
  reviewers: readonly Reviewer[],
): readonly Reviewer[] {
  return [...reviewers].sort(
    (a, b) =>
      Number(b.isRequired === true) - Number(a.isRequired === true) ||
      voteRank(a.decision) - voteRank(b.decision) ||
      a.identity.displayName.localeCompare(b.identity.displayName),
  );
}

/** Reviewer name for display: drops a leading "[scope]\\" (Azure group names). */
export function reviewerLabel(displayName: string): string {
  const stripped = displayName.replace(/^\[[^\]]*\]\\/, "");
  return stripped === "" ? displayName : stripped;
}
