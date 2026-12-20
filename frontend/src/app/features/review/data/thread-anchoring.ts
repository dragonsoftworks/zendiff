import type * as Monaco from "monaco-editor/editor/editor.api.js";

/** Side of a diff an anchor sits on, matching backend `shared.anchoring.Side`. */
export enum AnchorSide {
  Left = "LEFT",
  Right = "RIGHT",
}

/** Why a placement no longer matches the latest revision (`shared.anchoring.OutdatedReason`). */
export enum OutdatedReason {
  Edited = "EDITED",
  Deleted = "DELETED",
}

/** Discriminator mirroring backend sealed interface `shared.anchoring.Placement`. */
export enum PlacementKind {
  Placed = "placed",
  Outdated = "outdated",
}

/** 1-based inclusive line range on one side of a file (`shared.anchoring.Anchor`). */
export interface Anchor {
  readonly side: AnchorSide;
  readonly startLine: number;
  readonly endLine: number;
}

/** Backend anchoring result for a thread on the current revision. */
export type Placement =
  | { readonly kind: PlacementKind.Placed; readonly anchor: Anchor }
  | {
      readonly kind: PlacementKind.Outdated;
      readonly anchor: Anchor;
      readonly reason: OutdatedReason;
    };

/** Provider-neutral thread anchor captured when the comment thread was created. */
export interface ThreadAnchor {
  readonly threadId: string;
  readonly file: string;
  readonly side: AnchorSide;
  readonly startLine: number;
  readonly endLine: number;
  readonly revision: string;
}

/** Neutral thread anchor paired with the backend placement on the current revision. */
export interface AnchoredThread {
  readonly thread: ThreadAnchor;
  readonly placement: Placement;
}

/** View-zone descriptor positioned beneath an anchored line range in a Monaco diff pane. */
export interface ThreadViewZoneSpec {
  readonly threadId: string;
  readonly side: AnchorSide;
  readonly afterLineNumber: number;
  readonly outdated: boolean;
  readonly outdatedReason?: OutdatedReason;
  readonly originalRevision: string;
  readonly originalStartLine: number;
  readonly originalEndLine: number;
}

/** Monaco decorations and view-zone specs targeting one pane of `IStandaloneDiffEditor`. */
export interface SideEditorAnnotations {
  readonly decorations: Monaco.editor.IModelDeltaDecoration[];
  readonly viewZones: ThreadViewZoneSpec[];
}

/** Combined annotations split for Monaco's original (left) and modified (right) editors. */
export interface DiffEditorThreadAnnotations {
  readonly original: SideEditorAnnotations;
  readonly modified: SideEditorAnnotations;
}

/** Optional constraints when mapping threads onto the currently displayed diff models. */
export interface MapThreadsOptions {
  readonly filePath?: string;
  readonly originalLineCount?: number;
  readonly modifiedLineCount?: number;
}

function clampLine(line: number, maxLine: number | undefined): number {
  const safeMin = Math.max(1, line);
  if (maxLine === undefined) {
    return safeMin;
  }
  return maxLine < 1 ? 0 : Math.min(safeMin, maxLine);
}

function clampAnchorRange(
  anchor: Anchor,
  maxLine: number | undefined,
): { readonly startLine: number; readonly endLine: number } {
  const start = clampLine(anchor.startLine, maxLine);
  const end = Math.max(start, clampLine(anchor.endLine, maxLine));
  return { startLine: start, endLine: end };
}

function lineRangeText(start: number, end: number): string {
  return start === end ? `L${start}` : `L${start}-${end}`;
}

function buildHoverText(thread: ThreadAnchor, placement: Placement): string {
  const origin = `${thread.revision} ${lineRangeText(thread.startLine, thread.endLine)}`;
  if (placement.kind === PlacementKind.Outdated) {
    const why =
      placement.reason === OutdatedReason.Deleted ? "deleted" : "edited";
    return `Thread ${thread.threadId} (outdated: ${why}; originally ${origin})`;
  }
  if (
    placement.anchor.startLine !== thread.startLine ||
    placement.anchor.endLine !== thread.endLine
  ) {
    return `Thread ${thread.threadId} (shifted from ${origin})`;
  }
  return `Thread ${thread.threadId} (${origin})`;
}

function buildDecoration(
  thread: ThreadAnchor,
  placement: Placement,
  startLine: number,
  endLine: number,
): Monaco.editor.IModelDeltaDecoration {
  const outdated = placement.kind === PlacementKind.Outdated;
  const deleted = outdated && placement.reason === OutdatedReason.Deleted;
  const lineClass = outdated
    ? deleted
      ? "zd-thread-line zd-thread-line-outdated zd-thread-line-deleted"
      : "zd-thread-line zd-thread-line-outdated"
    : "zd-thread-line";
  const gutterClass = outdated
    ? "zd-thread-gutter zd-thread-gutter-outdated"
    : "zd-thread-gutter";
  const glyphClass = outdated
    ? "zd-thread-glyph zd-thread-glyph-outdated"
    : "zd-thread-glyph";

  const lineNumber = Math.max(1, startLine);
  const endLineNumber = Math.max(lineNumber, endLine);

  return {
    range: {
      startLineNumber: lineNumber,
      startColumn: 1,
      endLineNumber,
      endColumn: 1,
    },
    options: {
      isWholeLine: true,
      className: lineClass,
      linesDecorationsClassName: gutterClass,
      glyphMarginClassName: glyphClass,
      hoverMessage: { value: buildHoverText(thread, placement) },
    },
  };
}

function buildViewZone(
  thread: ThreadAnchor,
  placement: Placement,
  afterLineNumber: number,
): ThreadViewZoneSpec {
  const base: ThreadViewZoneSpec = {
    threadId: thread.threadId,
    side: placement.anchor.side,
    afterLineNumber,
    outdated: placement.kind === PlacementKind.Outdated,
    originalRevision: thread.revision,
    originalStartLine: thread.startLine,
    originalEndLine: thread.endLine,
  };
  if (placement.kind === PlacementKind.Outdated) {
    return { ...base, outdatedReason: placement.reason };
  }
  return base;
}

/**
 * Maps neutral thread anchors and backend anchoring placements onto Monaco diff-editor
 * decorations and view-zone specs, split between the original (left) and modified (right)
 * editors.
 */
export function mapThreadsToDiffEditor(
  entries: readonly AnchoredThread[],
  options: MapThreadsOptions = {},
): DiffEditorThreadAnnotations {
  const original: SideEditorAnnotations = { decorations: [], viewZones: [] };
  const modified: SideEditorAnnotations = { decorations: [], viewZones: [] };

  for (const { thread, placement } of entries) {
    if (options.filePath !== undefined && thread.file !== options.filePath) {
      continue;
    }
    const side = placement.anchor.side;
    const isLeft = side === AnchorSide.Left;
    const maxLine = isLeft
      ? options.originalLineCount
      : options.modifiedLineCount;
    const clamped = clampAnchorRange(placement.anchor, maxLine);
    const target = isLeft ? original : modified;

    target.decorations.push(
      buildDecoration(thread, placement, clamped.startLine, clamped.endLine),
    );
    target.viewZones.push(buildViewZone(thread, placement, clamped.endLine));
  }

  return { original, modified };
}
