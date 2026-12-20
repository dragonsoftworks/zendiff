import type * as Monaco from "monaco-editor/editor/editor.api.js";
import {
  WORD_INSERT_CLASS,
  insertedWordDecorations,
} from "./diff-editor-word-decorations";

const LINES = ["const a = 1;", "const b = 2;"];

const model = {
  getLineCount: () => LINES.length,
  getLineMaxColumn: (line: number) => (LINES[line - 1] ?? "").length + 1,
} as unknown as Monaco.editor.ITextModel;

function change(
  startLine: number,
  startColumn: number,
  endLine: number,
  endColumn: number,
): Monaco.editor.ILineChange {
  return {
    originalStartLineNumber: startLine,
    originalEndLineNumber: endLine,
    modifiedStartLineNumber: startLine,
    modifiedEndLineNumber: endLine,
    charChanges: [
      {
        originalStartLineNumber: startLine,
        originalStartColumn: startColumn,
        originalEndLineNumber: endLine,
        originalEndColumn: endColumn,
        modifiedStartLineNumber: startLine,
        modifiedStartColumn: startColumn,
        modifiedEndLineNumber: endLine,
        modifiedEndColumn: endColumn,
      },
    ],
  };
}

describe("insertedWordDecorations", () => {
  it("marks a word inside a line", () => {
    const decorations = insertedWordDecorations([change(1, 7, 1, 8)], model);
    expect(decorations).toHaveLength(1);
    expect(decorations[0]?.range).toEqual({
      startLineNumber: 1,
      startColumn: 7,
      endLineNumber: 1,
      endColumn: 8,
    });
    expect(decorations[0]?.options.inlineClassName).toBe(WORD_INSERT_CLASS);
  });

  it("skips a piece that covers its whole line", () => {
    expect(insertedWordDecorations([change(1, 1, 1, 13)], model)).toEqual([]);
  });

  it("skips a piece that spans whole lines", () => {
    expect(insertedWordDecorations([change(1, 1, 2, 13)], model)).toEqual([]);
  });

  it("skips empty pieces and lines past the model", () => {
    expect(insertedWordDecorations([change(1, 4, 1, 4)], model)).toEqual([]);
    expect(insertedWordDecorations([change(5, 1, 5, 3)], model)).toEqual([]);
  });

  it("has no decorations for a change without character changes", () => {
    const bare = { ...change(1, 1, 1, 2), charChanges: undefined };
    expect(insertedWordDecorations([bare], model)).toEqual([]);
  });
});
