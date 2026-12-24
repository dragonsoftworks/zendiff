// UI-facing re-exports of the review feature's data models and helpers (rules.md rule 2).
export { ChangeKind, FileClass, isGenerated, isViewed } from "./changed-files";
export type {
  FileChange,
  FileGroup,
  HeaderCounts,
  ViewedMarks,
} from "./changed-files";
export { FileContentKind } from "./file-content";
export type { FileContentResponse } from "./file-content";
export {
  AnchorKind,
  Side,
  ThreadScope,
  ThreadStatus,
  filterByScope,
  isResolved,
  isSystemThread,
  orderComments,
  scopeCounts,
  sortThreads,
} from "./threads";
export type {
  CommentThreadView,
  CommentView,
  ThreadScopeCounts,
} from "./threads";
export {
  ContentStatus,
  EntryKind,
  PR_DRAFT_KEY,
  fileDraftKey,
  replyDraftKey,
} from "./review-page.model";
export type { FileView } from "./review-content";
export { OutdatedReason, PlacementKind } from "./thread-anchoring";
export { mapThreadsToDiffEditor } from "./thread-anchoring";
export type { AnchoredThread } from "./thread-anchoring";
export { splitLines } from "./anchor-placement";
export { WriteKind } from "./review-writes";
