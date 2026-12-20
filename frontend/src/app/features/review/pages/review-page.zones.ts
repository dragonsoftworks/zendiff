/** View zones of the diff pane: placed threads and the inline composer. Framework-free. */
import {
  DiffDecorationKind,
  DiffSide,
} from "../../../shared/ui/diff-editor/diff-editor.component";
import type {
  DiffDecoration,
  DiffViewZone,
} from "../../../shared/ui/diff-editor/diff-editor.component";
import { splitLines } from "../data/anchor-placement";
import { AnchorSide, mapThreadsToDiffEditor } from "../data/thread-anchoring";
import type { AnchoredThread } from "../data/thread-anchoring";

/** Zone id of the new-thread composer. */
export const COMPOSE_ZONE_ID = "compose";

/** Where the new-thread composer sits. */
export interface ComposeAt {
  readonly side: AnchorSide;
  readonly startLine: number;
  readonly endLine: number;
}

export interface DiffZones {
  readonly zones: readonly DiffViewZone[];
  /** One gutter marker per placed thread. */
  readonly decorations: readonly DiffDecoration[];
  /** Thread ids whose placement is outdated. */
  readonly outdated: ReadonlySet<string>;
}

export const diffSideOf = (side: AnchorSide): DiffSide =>
  side === AnchorSide.Left ? DiffSide.Original : DiffSide.Modified;

export const anchorSideOf = (side: DiffSide): AnchorSide =>
  side === DiffSide.Original ? AnchorSide.Left : AnchorSide.Right;

/** Zones for the anchored threads of `path` (clamped to the content) plus the composer, if open. */
export function buildZones(
  entries: readonly AnchoredThread[],
  path: string,
  original: string,
  modified: string,
  compose: ComposeAt | undefined,
): DiffZones {
  const mapped = mapThreadsToDiffEditor(entries, {
    filePath: path,
    originalLineCount: splitLines(original).length,
    modifiedLineCount: splitLines(modified).length,
  });
  const toZones = (
    side: DiffSide,
    specs: typeof mapped.original.viewZones,
  ): DiffViewZone[] =>
    specs.map((z) => ({ id: z.threadId, side, afterLine: z.afterLineNumber }));
  const zones = [
    ...toZones(DiffSide.Original, mapped.original.viewZones),
    ...toZones(DiffSide.Modified, mapped.modified.viewZones),
  ];
  if (compose !== undefined) {
    zones.push({
      id: COMPOSE_ZONE_ID,
      side: diffSideOf(compose.side),
      afterLine: compose.endLine,
    });
  }
  const outdated = new Set(
    [...mapped.original.viewZones, ...mapped.modified.viewZones]
      .filter((z) => z.outdated)
      .map((z) => z.threadId),
  );
  const toDecorations = (
    side: DiffSide,
    annotations: typeof mapped.original,
  ): DiffDecoration[] =>
    annotations.decorations.map((d, i) => ({
      id: annotations.viewZones[i]?.threadId ?? "",
      side,
      startLine: d.range.startLineNumber,
      endLine: d.range.endLineNumber,
      kind: annotations.viewZones[i]?.outdated
        ? DiffDecorationKind.Outdated
        : DiffDecorationKind.Thread,
    }));
  const decorations = [
    ...toDecorations(DiffSide.Original, mapped.original),
    ...toDecorations(DiffSide.Modified, mapped.modified),
  ];
  return { zones, decorations, outdated };
}

/** Thread zone ids in reading order (line, then original before modified); the composer is left out. */
export function threadOrder(zones: readonly DiffViewZone[]): string[] {
  return zones
    .filter((z) => z.id !== COMPOSE_ZONE_ID)
    .sort(
      (a, b) =>
        a.afterLine - b.afterLine ||
        (a.side === b.side ? 0 : a.side === DiffSide.Original ? -1 : 1),
    )
    .map((z) => z.id);
}

/** The thread after (`1`) or before (`-1`) `current`, wrapping; the first or last when `current` is unknown. */
export function stepThread(
  order: readonly string[],
  current: string | undefined,
  delta: -1 | 1,
): string | undefined {
  if (order.length === 0) return undefined;
  const at = current === undefined ? -1 : order.indexOf(current);
  if (at < 0) return delta === 1 ? order[0] : order[order.length - 1];
  return order[(at + delta + order.length) % order.length];
}
