/** View zones of the diff pane: placed threads and the inline composer. Framework-free. */
import { DiffSide } from "../../../shared/ui/diff-editor/diff-editor.component";
import type { DiffViewZone } from "../../../shared/ui/diff-editor/diff-editor.component";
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
  return { zones, outdated };
}
