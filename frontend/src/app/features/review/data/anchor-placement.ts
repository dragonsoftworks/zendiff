/**
 * Places a comment anchor made on an older revision of a file onto the latest one.
 * Unchanged lines are matched
 * with a line diff; an intact range moves with its lines, anything else is Outdated at
 * the best-known position. Framework-free.
 */
import { ChangeKind } from "../../../api";
import type { RevisionResponse } from "../../../api";
import type { FileChange } from "./changed-files";
import type { ContentCache, ContentRef, FileView } from "./review-content";
import { anchorOf } from "./review-page.model";
import { Side } from "./threads";
import type { CommentThreadView } from "./threads";
import { OutdatedReason, PlacementKind } from "./thread-anchoring";
import type { Anchor, Placement } from "./thread-anchoring";

/** Longest middle part (old lines x new lines) the line diff compares; a bigger one counts as rewritten. */
const MAX_CELLS = 4_000_000;

/** Splits on LF, CRLF and CR; a final terminator does not start an extra line. */
export function splitLines(content: string): string[] {
  if (content === "") return [];
  const parts = content.split(/\r\n|\r|\n/);
  if (/[\r\n]$/.test(content)) parts.pop();
  return parts;
}

/** For each old line, the index of the same line in `next`, or -1 when deleted or edited. */
export function matchLines(old: readonly string[], next: readonly string[]) {
  const map = new Array<number>(old.length).fill(-1);
  let lo = 0;
  while (lo < old.length && lo < next.length && old[lo] === next[lo]) {
    map[lo] = lo;
    lo += 1;
  }
  let oldHi = old.length;
  let nextHi = next.length;
  while (oldHi > lo && nextHi > lo && old[oldHi - 1] === next[nextHi - 1]) {
    oldHi -= 1;
    nextHi -= 1;
    map[oldHi] = nextHi;
  }
  const n = oldHi - lo;
  const m = nextHi - lo;
  if (n === 0 || m === 0 || n * m > MAX_CELLS) return map;
  const width = m + 1;
  const table = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * width + j] =
        old[lo + i] === next[lo + j]
          ? (table[(i + 1) * width + j + 1] ?? 0) + 1
          : Math.max(
              table[(i + 1) * width + j] ?? 0,
              table[i * width + j + 1] ?? 0,
            );
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (old[lo + i] === next[lo + j]) {
      map[lo + i] = lo + j;
      i += 1;
      j += 1;
    } else if (
      (table[(i + 1) * width + j] ?? 0) >= (table[i * width + j + 1] ?? 0)
    ) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return map;
}

function intact(map: readonly number[], first: number, last: number): boolean {
  for (let i = first; i <= last; i++) {
    const at = map[i] ?? -1;
    if (at < 0 || (i > first && at !== (map[i - 1] ?? -1) + 1)) return false;
  }
  return true;
}

/** An anchor made on `from` (1-based, inclusive lines), placed onto `to` of the same side. */
export function placeAnchor(
  anchor: Anchor,
  from: string,
  to: string,
): Placement {
  const old = splitLines(from);
  const next = splitLines(to);
  if (anchor.endLine > old.length) {
    return {
      kind: PlacementKind.Outdated,
      anchor,
      reason: OutdatedReason.Edited,
    };
  }
  const map = matchLines(old, next);
  const first = anchor.startLine - 1;
  const last = anchor.endLine - 1;
  if (intact(map, first, last)) {
    return {
      kind: PlacementKind.Placed,
      anchor: {
        side: anchor.side,
        startLine: (map[first] ?? 0) + 1,
        endLine: (map[last] ?? 0) + 1,
      },
    };
  }
  let before = -1;
  for (let i = first - 1; i >= 0 && before < 0; i--) before = map[i] ?? -1;
  let after = next.length;
  for (let i = last + 1; i < map.length && after === next.length; i++) {
    const at = map[i] ?? -1;
    after = at < 0 ? next.length : at;
  }
  const noneSurvive = map.slice(first, last + 1).every((at) => at < 0);
  const reason =
    noneSurvive && after === before + 1
      ? OutdatedReason.Deleted
      : OutdatedReason.Edited;
  const lastLine = Math.max(1, next.length);
  const start = Math.min(before + 2, lastLine);
  const end = Math.min(Math.max(start, after), lastLine);
  return {
    kind: PlacementKind.Outdated,
    anchor: { side: anchor.side, startLine: start, endLine: end },
    reason,
  };
}

/** The result for a file that no longer has the anchored side (deleted or added away). */
export function placeOnMissingSide(anchor: Anchor): Placement {
  return {
    kind: PlacementKind.Outdated,
    anchor: { side: anchor.side, startLine: 1, endLine: 1 },
    reason: OutdatedReason.Deleted,
  };
}

/**
 * Fetches the file as it was on the thread's revision (base for a left anchor, head for a
 * right one) and places the anchor on the latest content in `view`.
 */
export async function placeOutdatedThread(
  thread: CommentThreadView,
  file: FileChange,
  view: FileView,
  revisions: readonly RevisionResponse[],
  cache: ContentCache,
): Promise<Placement> {
  const anchor = anchorOf(thread);
  const left = thread.anchor.side === Side.LEFT;
  const revision = revisions.find((r) => r.id === thread.revisionId);
  const missing = left
    ? file.kind === ChangeKind.ADD
    : file.kind === ChangeKind.DELETE;
  if (missing) return placeOnMissingSide(anchor);
  if (revision === undefined) return { kind: PlacementKind.Placed, anchor };
  const ref: ContentRef = {
    path: left ? (file.oldPath ?? file.path) : file.path,
    commit: left ? revision.baseSha : revision.headSha,
  };
  try {
    const then = await cache.load(ref);
    return placeAnchor(
      anchor,
      then.text ?? "",
      left ? view.original : view.modified,
    );
  } catch {
    return {
      kind: PlacementKind.Outdated,
      anchor,
      reason: OutdatedReason.Edited,
    };
  }
}
