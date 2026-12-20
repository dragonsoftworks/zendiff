import type * as Monaco from "monaco-editor/editor/editor.api.js";
import {
  DiffMode,
  DiffSide,
  addEditorZone,
  applyZoneBatch,
  buildViewZone,
  mapLineToOppositeSide,
  measuredZoneHeight,
  primaryLineFor,
  removeEditorZone,
  targetPrimaryEditor,
} from "./diff-editor-view-zone-layout";

function makeEditor() {
  const ops: string[] = [];
  const zones = new Map<string, Monaco.editor.IViewZone>();
  let seq = 0;
  const editor = {
    changeViewZones: (
      cb: (accessor: Monaco.editor.IViewZoneChangeAccessor) => void,
    ) => {
      cb({
        addZone: (zone) => {
          const id = `z-${++seq}`;
          zones.set(id, zone);
          ops.push(`add:${id}`);
          return id;
        },
        removeZone: (id) => {
          zones.delete(id);
          ops.push(`remove:${id}`);
        },
        layoutZone: (id) => {
          ops.push(`layout:${id}`);
        },
      });
    },
  } as unknown as Monaco.editor.IStandaloneCodeEditor;
  return { editor, zones, ops };
}

it("maps lines across insertions, deletions, replacements, and zero", () => {
  const changes: Monaco.editor.ILineChange[] = [
    {
      originalStartLineNumber: 2,
      originalEndLineNumber: 2,
      modifiedStartLineNumber: 2,
      modifiedEndLineNumber: 4,
      charChanges: undefined,
    },
    {
      originalStartLineNumber: 6,
      originalEndLineNumber: 7,
      modifiedStartLineNumber: 8,
      modifiedEndLineNumber: 0,
      charChanges: undefined,
    },
  ];

  expect(mapLineToOppositeSide(0, DiffSide.Original, changes)).toBe(0);
  expect(mapLineToOppositeSide(1, DiffSide.Original, changes)).toBe(1);
  expect(mapLineToOppositeSide(2, DiffSide.Original, changes)).toBe(2);
  expect(mapLineToOppositeSide(5, DiffSide.Modified, changes)).toBe(3);
  expect(mapLineToOppositeSide(6, DiffSide.Original, changes)).toBe(8);
  expect(mapLineToOppositeSide(9, DiffSide.Original, changes)).toBe(9);
  expect(mapLineToOppositeSide(3, DiffSide.Modified, null)).toBe(3);
});

it("picks target editors, and primary line numbers", () => {
  const spec = { id: "t1", side: DiffSide.Original, afterLine: 4 };
  const changes: Monaco.editor.ILineChange[] = [
    {
      originalStartLineNumber: 2,
      originalEndLineNumber: 2,
      modifiedStartLineNumber: 2,
      modifiedEndLineNumber: 5,
      charChanges: undefined,
    },
  ];

  expect(targetPrimaryEditor(spec, DiffMode.Split)).toBe(DiffSide.Original);
  expect(targetPrimaryEditor(spec, DiffMode.Unified)).toBe(DiffSide.Modified);
  expect(primaryLineFor(spec, DiffSide.Original, changes)).toBe(4);
  expect(primaryLineFor(spec, DiffSide.Modified, changes)).toBe(7);
});

it("builds view zones with optional height and measures overflowing height", () => {
  const node = document.createElement("div");
  expect(buildViewZone(3, node, undefined)).toEqual({
    afterLineNumber: 3,
    domNode: node,
    showInHiddenAreas: true,
    suppressMouseDown: false,
  });
  expect(buildViewZone(3, node, 96).heightInPx).toBe(96);

  Object.defineProperty(node, "scrollHeight", { value: 142.2 });
  const entry = {
    target: node,
    contentRect: { height: 120 } as DOMRectReadOnly,
  } as unknown as ResizeObserverEntry;
  expect(measuredZoneHeight(entry)).toBe(143);
});

it("adds, removes, and batches zone operations per side", () => {
  const orig = makeEditor();
  const mod = makeEditor();
  const editorFor = (side: DiffSide) =>
    side === DiffSide.Original ? orig.editor : mod.editor;

  const id = addEditorZone(
    orig.editor,
    buildViewZone(1, document.createElement("div"), 40),
  );
  expect(orig.zones.has(id)).toBe(true);
  removeEditorZone(orig.editor, id);
  expect(orig.zones.size).toBe(0);

  orig.ops.length = 0;
  applyZoneBatch(editorFor, [], (a, z) => a.layoutZone(z));
  expect(orig.ops).toEqual([]);
  expect(mod.ops).toEqual([]);

  applyZoneBatch(
    editorFor,
    [
      { side: DiffSide.Original, zoneId: "a" },
      { side: DiffSide.Modified, zoneId: "b" },
      { side: DiffSide.Original, zoneId: "c" },
    ],
    (a, z) => a.layoutZone(z),
  );
  expect(orig.ops).toEqual(["layout:a", "layout:c"]);
  expect(mod.ops).toEqual(["layout:b"]);
});
