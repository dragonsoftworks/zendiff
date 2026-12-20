import type * as Monaco from "monaco-editor/editor/editor.api.js";
import {
  DiffDecorationKind,
  DiffEditorDecorations,
  buildMarkerDecorations,
  normalizeLineSelection,
} from "./diff-editor-decorations";
import type {
  DiffLineClick,
  DiffLineSelection,
} from "./diff-editor-decorations";
import { DiffSide } from "./diff-editor-view-zones";
import { makeSideEditorStub } from "./diff-editor.testing";

const fakeMonaco = {
  editor: {
    MouseTargetType: {
      UNKNOWN: 0,
      GUTTER_GLYPH_MARGIN: 2,
      GUTTER_LINE_NUMBERS: 3,
      CONTENT_TEXT: 6,
    },
  },
  KeyCode: { Escape: 9 },
} as unknown as typeof Monaco;

function attachController() {
  const clicks: DiffLineClick[] = [];
  const ranges: DiffLineSelection[] = [];
  const controller = new DiffEditorDecorations({
    onLineClick: (e) => clicks.push(e),
    onLineRangeSelect: (e) => ranges.push(e),
  });
  const mod = makeSideEditorStub(
    () => undefined,
    () => undefined,
    () => "z-1",
  );
  controller.attachSide(
    fakeMonaco,
    mod as unknown as Monaco.editor.IStandaloneCodeEditor,
    DiffSide.Modified,
  );
  return { controller, mod, clicks, ranges };
}

it("builds whole-line marker decorations filtered by side", () => {
  const items = buildMarkerDecorations(
    [
      {
        id: "t1",
        side: DiffSide.Modified,
        startLine: 4,
        endLine: 2,
        kind: DiffDecorationKind.Thread,
      },
      {
        id: "t2",
        side: DiffSide.Original,
        startLine: 1,
        endLine: 3,
        kind: DiffDecorationKind.Outdated,
      },
    ],
    DiffSide.Modified,
  );

  expect(items).toEqual([
    {
      range: {
        startLineNumber: 4,
        startColumn: 1,
        endLineNumber: 4,
        endColumn: 1,
      },
      options: {
        isWholeLine: true,
        glyphMarginClassName: "diff-editor-thread-glyph",
        className: "diff-editor-thread-line",
      },
    },
  ]);
});

it("normalizes non-empty line selections and ignores empty carets", () => {
  expect(
    normalizeLineSelection(DiffSide.Original, {
      startLineNumber: 2,
      startColumn: 3,
      endLineNumber: 2,
      endColumn: 3,
    }),
  ).toBeUndefined();

  expect(
    normalizeLineSelection(DiffSide.Original, {
      startLineNumber: 5,
      startColumn: 4,
      endLineNumber: 2,
      endColumn: 1,
    }),
  ).toEqual({ side: DiffSide.Original, startLine: 2, endLine: 5 });
});

it("toggles hover glyphs and emits line clicks only from the glyph margin", () => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame"] });
  const { mod, clicks } = attachController();
  mod.handlers.mouseMove.forEach((fn) =>
    fn({ target: { position: { lineNumber: 3 } } }),
  );
  expect(mod.collections[0]?.items).toHaveLength(1);
  mod.handlers.mouseDown.forEach((fn) =>
    fn({ target: { type: 6, position: { lineNumber: 3 } } }),
  );
  mod.handlers.mouseDown.forEach((fn) =>
    fn({ target: { type: 2, position: { lineNumber: 3 } } }),
  );
  vi.advanceTimersToNextFrame();
  expect(clicks).toEqual([{ side: DiffSide.Modified, line: 3 }]);
  mod.handlers.mouseLeave.forEach((fn) => fn({ target: null }));
  expect(mod.collections[0]?.items).toEqual([]);
  vi.useRealTimers();
});

it("deduplicates selections, stops Escape propagation, applies markers, and disposes", () => {
  const { controller, mod, ranges } = attachController();
  const select = (sL: number, eL: number) =>
    mod.handlers.selection.forEach((fn) =>
      fn({
        selection: {
          startLineNumber: sL,
          startColumn: 1,
          endLineNumber: eL,
          endColumn: 2,
        },
      }),
    );

  select(4, 2);
  select(2, 4);
  expect(ranges).toEqual([
    { side: DiffSide.Modified, startLine: 2, endLine: 4 },
  ]);
  controller.resetSelection();
  select(2, 4);
  expect(ranges).toHaveLength(2);

  const stopPropagation = vi.fn();
  mod.handlers.keyDown.forEach((fn) => fn({ keyCode: 9, stopPropagation }));
  expect(stopPropagation).toHaveBeenCalledTimes(1);

  controller.apply([
    {
      id: "d1",
      side: DiffSide.Modified,
      startLine: 1,
      endLine: 1,
      kind: DiffDecorationKind.Outdated,
    },
  ]);
  expect(mod.collections[1]?.items).toHaveLength(1);

  controller.dispose();
  expect(mod.collections[0]?.items).toEqual([]);
  expect(mod.collections[1]?.items).toEqual([]);
  expect(mod.disposables.every((d) => d.mock.calls.length === 1)).toBe(true);
});
