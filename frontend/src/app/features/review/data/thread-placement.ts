/** Where a thread of an older revision sits on the latest content of its file. Framework-free. */
import { ChangeKind } from "../../../api";
import type { RevisionResponse } from "../../../api";
import { placeAnchor, placeOnMissingSide } from "./anchor-placement";
import type { FileChange } from "./changed-files";
import type { ContentCache, ContentRef, FileView } from "./review-content";
import { anchorOf } from "./review-page.model";
import { Side } from "./threads";
import type { CommentThreadView } from "./threads";
import { OutdatedReason, PlacementKind } from "./thread-anchoring";
import type { Placement } from "./thread-anchoring";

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
