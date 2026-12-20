import type * as Monaco from "monaco-editor/editor/editor.api.js";

/** Class of an inserted-word highlight; the fill is `--app-diff-add-text` (diff-editor.component.scss). */
export const WORD_INSERT_CLASS = "diff-editor-word-insert";

/**
 * Highlights for the words inserted inside changed lines of the modified side.
 * Monaco also paints a word highlight over lines that are added as a whole, which turns
 * every new block into a solid slab, so a piece that starts at column 1 and runs to the
 * line end is left out: those lines keep only the pale line fill.
 */
export function insertedWordDecorations(
  changes: readonly Monaco.editor.ILineChange[],
  modified: Monaco.editor.ITextModel,
): Monaco.editor.IModelDeltaDecoration[] {
  const decorations: Monaco.editor.IModelDeltaDecoration[] = [];
  for (const change of changes) {
    for (const piece of change.charChanges ?? []) {
      const startLine = piece.modifiedStartLineNumber;
      const endLine = piece.modifiedEndLineNumber;
      const empty =
        startLine === endLine &&
        piece.modifiedStartColumn === piece.modifiedEndColumn;
      if (
        empty ||
        startLine > modified.getLineCount() ||
        endLine > modified.getLineCount()
      ) {
        continue;
      }
      const wholeLines =
        piece.modifiedStartColumn === 1 &&
        piece.modifiedEndColumn >= modified.getLineMaxColumn(endLine);
      if (wholeLines) {
        continue;
      }
      decorations.push({
        range: {
          startLineNumber: startLine,
          startColumn: piece.modifiedStartColumn,
          endLineNumber: endLine,
          endColumn: piece.modifiedEndColumn,
        },
        options: { inlineClassName: WORD_INSERT_CLASS },
      });
    }
  }
  return decorations;
}
