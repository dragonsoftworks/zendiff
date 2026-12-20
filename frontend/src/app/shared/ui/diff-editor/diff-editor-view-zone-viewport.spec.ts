import type { ViewContainerRef } from "@angular/core";
import type * as Monaco from "monaco-editor/editor/editor.api.js";
import {
  applyZoneViewport,
  bindSideViewport,
  visibleZoneWidth,
  zoneScrollTransform,
} from "./diff-editor-view-zone-viewport";
import {
  DiffMode,
  DiffSide,
  DiffViewZoneManager,
} from "./diff-editor-view-zones";

interface FakeSide {
  editor: Monaco.editor.IStandaloneCodeEditor;
  zones: Map<string, Monaco.editor.IViewZone>;
  emitLayout: (contentWidth: number, verticalScrollbarWidth: number) => void;
  emitScroll: (scrollLeft: number, scrollLeftChanged: boolean) => void;
  disposed: ReturnType<typeof vi.fn>;
}

function makeFakeSide(
  contentWidth: number,
  verticalScrollbarWidth: number,
  scrollLeft: number,
): FakeSide {
  const zones = new Map<string, Monaco.editor.IViewZone>();
  let seq = 0;
  let layoutCb: ((e: Monaco.editor.EditorLayoutInfo) => void) | undefined;
  let scrollCb: ((e: Monaco.IScrollEvent) => void) | undefined;
  const disposed = vi.fn();

  const editor = {
    getLayoutInfo: () => ({ contentWidth, verticalScrollbarWidth }),
    getScrollLeft: () => scrollLeft,
    onDidLayoutChange: (cb: (e: Monaco.editor.EditorLayoutInfo) => void) => {
      layoutCb = cb;
      return { dispose: disposed };
    },
    onDidScrollChange: (cb: (e: Monaco.IScrollEvent) => void) => {
      scrollCb = cb;
      return { dispose: disposed };
    },
    changeViewZones: (
      cb: (accessor: Monaco.editor.IViewZoneChangeAccessor) => void,
    ) => {
      cb({
        addZone: (z) => {
          const id = `z-${++seq}`;
          zones.set(id, z);
          return id;
        },
        removeZone: (id) => {
          zones.delete(id);
        },
        layoutZone: () => undefined,
      });
    },
  } as unknown as Monaco.editor.IStandaloneCodeEditor;

  return {
    editor,
    zones,
    disposed,
    emitLayout: (cw, sb) =>
      layoutCb?.({
        contentWidth: cw,
        verticalScrollbarWidth: sb,
      } as Monaco.editor.EditorLayoutInfo),
    emitScroll: (sl, changed) =>
      scrollCb?.({
        scrollLeft: sl,
        scrollLeftChanged: changed,
      } as Monaco.IScrollEvent),
  };
}

describe("view-zone viewport helpers", () => {
  it("computes visible width as contentWidth minus scrollbar, clamped to zero", () => {
    expect(
      visibleZoneWidth({ contentWidth: 640, verticalScrollbarWidth: 14 }),
    ).toBe(626);
    expect(
      visibleZoneWidth({ contentWidth: 10, verticalScrollbarWidth: 14 }),
    ).toBe(0);
  });

  it("formats counter-scroll transform only for positive scrollLeft", () => {
    expect(zoneScrollTransform(0)).toBe("");
    expect(zoneScrollTransform(-5)).toBe("");
    expect(zoneScrollTransform(120)).toBe("translateX(120px)");
  });

  it("applies width, max-width backstop, and transform on the content node", () => {
    const node = document.createElement("div");
    applyZoneViewport(node, 512, 48);
    expect(node.style.width).toBe("512px");
    expect(node.style.maxWidth).toBe("512px");
    expect(node.style.transform).toBe("translateX(48px)");

    applyZoneViewport(node, undefined, 0);
    expect(node.style.transform).toBe("");
  });

  it("ignores scroll events that did not change scrollLeft", () => {
    const side = makeFakeSide(500, 14, 0);
    const changes: unknown[] = [];
    const { disposables } = bindSideViewport(side.editor, (next) =>
      changes.push({ ...next }),
    );
    side.emitScroll(20, false);
    expect(changes).toEqual([]);
    side.emitScroll(20, true);
    expect(changes).toEqual([{ width: 486, scrollLeft: 20 }]);
    side.emitLayout(400, 10);
    expect(changes).toEqual([
      { width: 486, scrollLeft: 20 },
      { width: 390, scrollLeft: 20 },
    ]);
    for (const d of disposables) d.dispose();
    expect(side.disposed).toHaveBeenCalledTimes(2);
  });
});

describe("DiffViewZoneManager viewport sizing and scroll pinning", () => {
  it("sizes zones to the visible width, tracks layout/scroll per side, and disposes listeners", () => {
    const orig = makeFakeSide(420, 12, 16);
    const mod = makeFakeSide(600, 14, 0);
    const diffEditor = {
      getOriginalEditor: () => orig.editor,
      getModifiedEditor: () => mod.editor,
      getLineChanges: () => [],
    } as unknown as Monaco.editor.IStandaloneDiffEditor;
    const manager = new DiffViewZoneManager(diffEditor, {} as ViewContainerRef);

    manager.sync(
      [
        { id: "orig-1", side: DiffSide.Original, afterLine: 2 },
        { id: "mod-1", side: DiffSide.Modified, afterLine: 3 },
      ],
      DiffMode.Split,
      undefined,
    );

    const origContent = [...orig.zones.values()]
      .find((z) => z.domNode.dataset["zoneId"] === "orig-1")
      ?.domNode.querySelector<HTMLElement>(".diff-editor-view-zone-content");
    const modContent = [...mod.zones.values()]
      .find((z) => z.domNode.dataset["zoneId"] === "mod-1")
      ?.domNode.querySelector<HTMLElement>(".diff-editor-view-zone-content");

    expect(origContent?.style.width).toBe("408px");
    expect(origContent?.style.maxWidth).toBe("408px");
    expect(origContent?.style.transform).toBe("translateX(16px)");
    expect(modContent?.style.width).toBe("586px");
    expect(modContent?.style.maxWidth).toBe("586px");
    expect(modContent?.style.transform).toBe("");

    mod.emitLayout(500, 10);
    mod.emitScroll(90, true);
    expect(modContent?.style.width).toBe("490px");
    expect(modContent?.style.maxWidth).toBe("490px");
    expect(modContent?.style.transform).toBe("translateX(90px)");
    expect(origContent?.style.width).toBe("408px");
    expect(origContent?.style.transform).toBe("translateX(16px)");

    manager.sync(
      [{ id: "orig-1", side: DiffSide.Original, afterLine: 2 }],
      DiffMode.Unified,
      undefined,
    );
    expect(origContent?.style.width).toBe("490px");
    expect(origContent?.style.maxWidth).toBe("490px");
    expect(origContent?.style.transform).toBe("translateX(90px)");

    manager.dispose();
    expect(orig.disposed).toHaveBeenCalledTimes(2);
    expect(mod.disposed).toHaveBeenCalledTimes(2);
  });
});
