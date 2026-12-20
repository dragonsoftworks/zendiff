/** Pure model and helpers for review comment threads (M3 contract, UI.md section 4). Framework-free. */
import { AnchorKind, Side, ThreadStatus } from "../../../api";
import type { CommentResponse, CommentThreadResponse } from "../../../api";
import { AnchorSide } from "./thread-anchoring";

export { AnchorKind, AnchorSide, Side, ThreadStatus };
export type {
  CommentResponse,
  CommentThreadResponse,
  Identity,
  ThreadAnchor,
} from "../../../api";

/** UI scope filter for comment threads (`UI.md` section 4). */
export enum ThreadScope {
  Active = "active",
  Resolved = "resolved",
  All = "all",
}

/** A comment as the API sends it, plus an optional display role label (e.g. "Author"). */
export type CommentView = CommentResponse & {
  readonly role?: string | undefined;
};

/** A thread as the API sends it, plus UI-only optimistic state. */
export type CommentThreadView = Omit<CommentThreadResponse, "comments"> & {
  readonly comments: CommentView[];
  /** True while an optimistic create, reply, or status change is in flight. */
  readonly pending?: boolean | undefined;
  /** Inline error message when the latest optimistic operation failed. */
  readonly error?: string | undefined;
  /** Token creation page offered next to a missing-scope error. */
  readonly errorTokenUrl?: string | undefined;
};

export interface ThreadScopeCounts {
  readonly active: number;
  readonly resolved: number;
  readonly all: number;
}

/** A comment annotated with reply depth for rendering inside a thread card. */
export interface OrderedComment {
  readonly comment: CommentView;
  readonly isReply: boolean;
  readonly depth: number;
}

/** Maps a thread status to whether it is considered resolved (closed). */
export function isResolved(status: ThreadStatus): boolean {
  switch (status) {
    case ThreadStatus.OPEN:
      return false;
    case ThreadStatus.RESOLVED:
    case ThreadStatus.WONT_FIX:
      return true;
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

/** True when a thread counts as active (`pending` always counts as active). */
export function isThreadActive(thread: CommentThreadView): boolean {
  return thread.pending === true || !isResolved(thread.status);
}

/** True when a thread counts as resolved (not pending and status is resolved/won't-fix). */
export function isThreadResolved(thread: CommentThreadView): boolean {
  return !isThreadActive(thread);
}

/** True when all comments in the thread are system-generated events. */
export function isSystemThread(thread: CommentThreadView): boolean {
  return thread.comments.length > 0 && thread.comments.every((c) => c.system);
}

/** Computes Active / Resolved / All counts (`pending` counts as active). */
export function scopeCounts(
  threads: readonly CommentThreadView[],
): ThreadScopeCounts {
  let active = 0;
  let resolved = 0;
  for (const thread of threads) {
    if (isThreadActive(thread)) {
      active += 1;
    } else {
      resolved += 1;
    }
  }
  return { active, resolved, all: threads.length };
}

/** Filters threads by scope without mutating the input array. */
export function filterByScope<T extends CommentThreadView>(
  threads: readonly T[],
  scope: ThreadScope,
): T[] {
  switch (scope) {
    case ThreadScope.All:
      return [...threads];
    case ThreadScope.Active:
      return threads.filter(isThreadActive);
    case ThreadScope.Resolved:
      return threads.filter(isThreadResolved);
    default: {
      const exhaustive: never = scope;
      return exhaustive;
    }
  }
}

function anchorRank(kind: AnchorKind): number {
  switch (kind) {
    case AnchorKind.PULL_REQUEST:
      return 0;
    case AnchorKind.FILE:
      return 1;
    case AnchorKind.LINE:
      return 2;
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sideRank(side: Side | undefined): number {
  switch (side) {
    case Side.LEFT:
      return 0;
    case Side.RIGHT:
      return 1;
    case undefined:
      return 2;
    default: {
      const exhaustive: never = side;
      return exhaustive;
    }
  }
}

function compareByTime(a: string, b: string): number {
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) {
    return ta - tb;
  }
  return compareStrings(a, b);
}

/**
 * Sorts threads deterministically: PR-level first, then file-level, then line-anchored
 * ordered by path, start line, end line, side, updated time, and id.
 */
export function sortThreads<T extends CommentThreadView>(
  threads: readonly T[],
): T[] {
  return [...threads].sort((a, b) => {
    const rankDiff = anchorRank(a.anchor.kind) - anchorRank(b.anchor.kind);
    if (rankDiff !== 0) {
      return rankDiff;
    }
    const pathDiff = compareStrings(a.anchor.path ?? "", b.anchor.path ?? "");
    if (pathDiff !== 0) {
      return pathDiff;
    }
    const startDiff = (a.anchor.startLine ?? 0) - (b.anchor.startLine ?? 0);
    if (startDiff !== 0) {
      return startDiff;
    }
    const endDiff = (a.anchor.endLine ?? 0) - (b.anchor.endLine ?? 0);
    if (endDiff !== 0) {
      return endDiff;
    }
    const sideDiff = sideRank(a.anchor.side) - sideRank(b.anchor.side);
    if (sideDiff !== 0) {
      return sideDiff;
    }
    const timeDiff = compareByTime(a.updatedAt, b.updatedAt);
    return timeDiff !== 0 ? timeDiff : compareStrings(a.id, b.id);
  });
}

function compareComments(a: CommentView, b: CommentView): number {
  const timeDiff = compareByTime(a.createdAt, b.createdAt);
  return timeDiff !== 0 ? timeDiff : compareStrings(a.id, b.id);
}

/** Orders comments oldest-first with replies placed right after their parent. */
export function orderComments(
  comments: readonly CommentView[],
): OrderedComment[] {
  const ids = new Set(comments.map((c) => c.id));
  const children = new Map<string, CommentView[]>();
  const roots: CommentView[] = [];

  for (const comment of comments) {
    if (comment.parentId !== undefined && ids.has(comment.parentId)) {
      const list = children.get(comment.parentId) ?? [];
      list.push(comment);
      children.set(comment.parentId, list);
    } else {
      roots.push(comment);
    }
  }

  roots.sort(compareComments);
  const out: OrderedComment[] = [];
  const visit = (comment: CommentView, depth: number): void => {
    out.push({ comment, isReply: depth > 0, depth });
    const replies = children.get(comment.id);
    if (replies === undefined) {
      return;
    }
    replies.sort(compareComments);
    for (const reply of replies) {
      visit(reply, depth + 1);
    }
  };
  for (const root of roots) {
    visit(root, 0);
  }
  return out;
}
