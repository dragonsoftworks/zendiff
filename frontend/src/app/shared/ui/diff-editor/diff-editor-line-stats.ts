/** The parts of Monaco's line change the counter reads (1-based, end 0 = no lines on that side). */
export interface LineChangeRange {
  readonly originalStartLineNumber: number;
  readonly originalEndLineNumber: number;
  readonly modifiedStartLineNumber: number;
  readonly modifiedEndLineNumber: number;
}

/** Lines added and removed by a diff. */
export interface LineStats {
  readonly added: number;
  readonly removed: number;
}

function sideLines(start: number, end: number): number {
  return end === 0 ? 0 : end - start + 1;
}

/** Added = modified-side lines of every change, removed = original-side lines. */
export function countLineChanges(
  changes: readonly LineChangeRange[],
): LineStats {
  let added = 0;
  let removed = 0;
  for (const change of changes) {
    added += sideLines(
      change.modifiedStartLineNumber,
      change.modifiedEndLineNumber,
    );
    removed += sideLines(
      change.originalStartLineNumber,
      change.originalEndLineNumber,
    );
  }
  return { added, removed };
}
