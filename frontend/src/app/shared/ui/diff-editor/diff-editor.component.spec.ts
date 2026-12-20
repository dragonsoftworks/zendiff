import type { ComponentFixture } from "@angular/core/testing";
import { DiffMode, DiffSide } from "./diff-editor.component";
import type {
  DiffEditorComponent,
  DiffLineClick,
  DiffLineSelection,
} from "./diff-editor.component";
import { createDiffFixture, createMonacoHarness } from "./diff-editor.testing";
import type { MonacoTestHarness } from "./diff-editor.testing";

const ref = vi.hoisted(() => ({
  current: undefined as unknown as MonacoTestHarness,
}));

vi.mock("monaco-editor/editor/editor.api.js", () => ({
  editor: {
    createModel: (...args: Parameters<MonacoTestHarness["createModel"]>) =>
      ref.current.createModel(...args),
    createDiffEditor: (
      ...args: Parameters<MonacoTestHarness["createDiffEditor"]>
    ) => ref.current.createDiffEditor(...args),
    setModelLanguage: (
      ...args: Parameters<MonacoTestHarness["setModelLanguage"]>
    ) => ref.current.setModelLanguage(...args),
    defineTheme: (...args: Parameters<MonacoTestHarness["defineTheme"]>) =>
      ref.current.defineTheme(...args),
    setTheme: (...args: Parameters<MonacoTestHarness["setTheme"]>) =>
      ref.current.setTheme(...args),
    MouseTargetType: { UNKNOWN: 0, GUTTER_GLYPH_MARGIN: 2, CONTENT_TEXT: 6 },
  },
  languages: { getLanguages: () => ref.current.getLanguages() },
  KeyCode: { Escape: 9 },
}));
vi.mock("monaco-editor/basic-languages/monaco.contribution.js", () => ({}));

const mocks = createMonacoHarness();
ref.current = mocks;

function setupHooks(): void {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", mocks.FakeResizeObserver);
    mocks.reset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
}

describe("DiffEditorComponent options and language", () => {
  setupHooks();

  it("configures big-file options and detects language from path", async () => {
    const fixture = createDiffFixture("a\nb\n", "a\nc\n", {
      path: "src/App.java",
    });
    await fixture.whenStable();

    expect(mocks.createDiffEditor).toHaveBeenCalledTimes(1);
    expect(mocks.createModel).toHaveBeenCalledWith("a\nb\n", "java");
    expect(mocks.createModel).toHaveBeenCalledWith("a\nc\n", "java");
    expect(mocks.createDiffEditor).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        readOnly: true,
        renderSideBySide: true,
        maxComputationTime: 1000,
        ignoreTrimWhitespace: false,
        renderOverviewRuler: true,
        glyphMargin: true,
        hideUnchangedRegions: expect.objectContaining({ enabled: true }),
      }),
    );
    fixture.destroy();
  });

  it("matches filenames and longest extension, falling back to plaintext", async () => {
    const fixture = createDiffFixture("FROM alpine", "FROM node", {
      path: "docker/Dockerfile",
    });
    await fixture.whenStable();
    expect(mocks.createModel).toHaveBeenCalledWith("FROM alpine", "dockerfile");

    fixture.componentRef.setInput("path", "types/index.d.ts");
    fixture.componentRef.setInput("original", "declare const x: 1;");
    fixture.componentRef.setInput("modified", "declare const x: 2;");
    fixture.detectChanges();
    await fixture.whenStable();
    expect(mocks.createModel).toHaveBeenCalledWith(
      "declare const x: 1;",
      "dts",
    );

    fixture.componentRef.setInput("path", "notes.unknownext");
    fixture.componentRef.setInput("original", "hi");
    fixture.componentRef.setInput("modified", "bye");
    fixture.detectChanges();
    await fixture.whenStable();
    expect(mocks.createModel).toHaveBeenCalledWith("hi", "plaintext");
    fixture.destroy();
  });
});

describe("DiffEditorComponent mode switch", () => {
  setupHooks();

  it("switches mode and readOnly without recreating the editor", async () => {
    const fixture = createDiffFixture("a", "b", {
      path: "a.java",
      mode: DiffMode.Split,
    });
    await fixture.whenStable();

    fixture.componentRef.setInput("mode", DiffMode.Unified);
    fixture.componentRef.setInput("readOnly", false);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(mocks.createDiffEditor).toHaveBeenCalledTimes(1);
    const editor = mocks.createDiffEditor.mock.results[0]?.value;
    expect(editor.updateOptions).toHaveBeenLastCalledWith({
      renderSideBySide: false,
      readOnly: false,
    });
    fixture.destroy();
  });
});

describe("DiffEditorComponent model cache", () => {
  setupHooks();

  it("reuses cached models when switching back without recreating the editor", async () => {
    const fixture = createDiffFixture("orig-a", "mod-a", { path: "a.java" });
    await fixture.whenStable();

    fixture.componentRef.setInput("path", "b.xml");
    fixture.componentRef.setInput("original", "orig-b");
    fixture.componentRef.setInput("modified", "mod-b");
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.componentRef.setInput("path", "a.java");
    fixture.componentRef.setInput("original", "orig-a");
    fixture.componentRef.setInput("modified", "mod-a");
    fixture.detectChanges();
    await fixture.whenStable();

    expect(mocks.createDiffEditor).toHaveBeenCalledTimes(1);
    expect(mocks.createModel).toHaveBeenCalledTimes(4);
    expect(mocks.setModel).toHaveBeenLastCalledWith({
      original: mocks.models[0],
      modified: mocks.models[1],
    });
    fixture.destroy();
  });

  it("evicts and disposes the least-recently-used models after swapping", async () => {
    const fixture = createDiffFixture("orig-a", "mod-a", {
      path: "a.ts",
      maxCacheEntries: 2,
    });
    await fixture.whenStable();

    fixture.componentRef.setInput("path", "b.ts");
    fixture.componentRef.setInput("original", "orig-b");
    fixture.componentRef.setInput("modified", "mod-b");
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.componentRef.setInput("path", "a.ts");
    fixture.componentRef.setInput("original", "orig-a");
    fixture.componentRef.setInput("modified", "mod-a");
    fixture.detectChanges();
    await fixture.whenStable();

    mocks.calls.length = 0;
    fixture.componentRef.setInput("path", "c.ts");
    fixture.componentRef.setInput("original", "orig-c");
    fixture.componentRef.setInput("modified", "mod-c");
    fixture.detectChanges();
    await fixture.whenStable();

    expect(mocks.calls).toEqual([
      "setModel:orig-c",
      "model:orig-b",
      "model:mod-b",
    ]);
    expect(mocks.models[0]?.dispose).not.toHaveBeenCalled();
    expect(mocks.models[2]?.dispose).toHaveBeenCalledTimes(1);
    expect(mocks.models[3]?.dispose).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });
});

describe("DiffEditorComponent events and keyboard", () => {
  setupHooks();

  it("emits lineClicked from the glyph margin and toggles hover glyph", async () => {
    const fixture = createDiffFixture("a\nb\n", "a\nc\n", { path: "a.ts" });
    await fixture.whenStable();
    const clicks: DiffLineClick[] = [];
    fixture.componentInstance.lineClicked.subscribe((e) => clicks.push(e));
    const mod = mocks.getModifiedEditor();

    mod.handlers.mouseMove.forEach((fn) =>
      fn({ target: { position: { lineNumber: 2 } } }),
    );
    expect(mod.decorations).toHaveLength(1);
    mod.handlers.mouseDown.forEach((fn) =>
      fn({ target: { type: 6, position: { lineNumber: 2 } } }),
    );
    expect(clicks).toEqual([]);
    mod.handlers.mouseDown.forEach((fn) =>
      fn({ target: { type: 2, position: { lineNumber: 2 } } }),
    );
    expect(clicks).toEqual([{ side: DiffSide.Modified, line: 2 }]);
    mod.handlers.mouseLeave.forEach((fn) => fn({ target: null }));
    expect(mod.decorations).toHaveLength(0);
    fixture.destroy();
  });

  it("emits normalized lineRangeSelected for non-empty selections only", async () => {
    const fixture = createDiffFixture("1\n2\n3\n", "1\n2\n3\n", {
      path: "a.ts",
    });
    await fixture.whenStable();
    const ranges: DiffLineSelection[] = [];
    fixture.componentInstance.lineRangeSelected.subscribe((e) =>
      ranges.push(e),
    );
    const emit = (sL: number, sC: number, eL: number, eC: number) =>
      mocks.getOriginalEditor().handlers.selection.forEach((fn) =>
        fn({
          selection: {
            startLineNumber: sL,
            startColumn: sC,
            endLineNumber: eL,
            endColumn: eC,
          },
        }),
      );

    emit(2, 1, 2, 1);
    expect(ranges).toEqual([]);
    emit(4, 3, 2, 1);
    emit(4, 3, 2, 1);
    expect(ranges).toEqual([
      { side: DiffSide.Original, startLine: 2, endLine: 4 },
    ]);
    fixture.destroy();
  });
});

describe("DiffEditorComponent keyboard", () => {
  setupHooks();

  it("stops Escape propagation inside Monaco", async () => {
    const fixture = createDiffFixture("a", "b", { path: "a.ts" });
    await fixture.whenStable();
    const stopPropagation = vi.fn();
    mocks
      .getModifiedEditor()
      .handlers.keyDown.forEach((fn) => fn({ keyCode: 9, stopPropagation }));
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });
});

describe("DiffEditorComponent disposal", () => {
  setupHooks();

  it("disposes zones, listeners, editor, and all cached models on destroy", async () => {
    const fixture = createDiffFixture("orig-a", "mod-a", { path: "a.ts" });
    await fixture.whenStable();
    fixture.destroy();

    expect(mocks.resizeObserverDisconnect).toHaveBeenCalledTimes(1);
    expect(mocks.calls.indexOf("editor")).toBeLessThan(
      mocks.calls.indexOf("model:orig-a"),
    );
    expect(mocks.calls.indexOf("editor")).toBeLessThan(
      mocks.calls.indexOf("model:mod-a"),
    );
    expect(mocks.models.every((m) => m.dispose.mock.calls.length === 1)).toBe(
      true,
    );
    expect(
      mocks
        .getOriginalEditor()
        .disposables.every((d) => d.mock.calls.length === 1),
    ).toBe(true);
    expect(
      mocks
        .getModifiedEditor()
        .disposables.every((d) => d.mock.calls.length === 1),
    ).toBe(true);
  });

  it("creates nothing when destroyed before Monaco has loaded", async () => {
    const fixture = createDiffFixture("a", "b");
    fixture.destroy();
    await fixture.whenStable();
    expect(mocks.createDiffEditor).not.toHaveBeenCalled();
    expect(mocks.createModel).not.toHaveBeenCalled();
  });
});

describe("DiffEditorComponent theme", () => {
  let fixture: ComponentFixture<DiffEditorComponent> | undefined;
  setupHooks();

  afterEach(() => {
    document.documentElement.classList.remove("light");
    fixture?.destroy();
  });

  it("redefines the theme when html.light changes", async () => {
    fixture = createDiffFixture("a", "b");
    await fixture.whenStable();
    expect(mocks.defineTheme).toHaveBeenLastCalledWith(
      "zendiff",
      expect.objectContaining({ base: "vs-dark" }),
    );
    document.documentElement.classList.add("light");
    await fixture.whenStable();
    expect(mocks.defineTheme).toHaveBeenLastCalledWith(
      "zendiff",
      expect.objectContaining({ base: "vs" }),
    );
  });

  it("normalizes 3-digit hex, 6-digit hex, and rgb tokens with alpha", async () => {
    const style = document.documentElement.style;
    style.setProperty("--mat-sys-outline", "#abc");
    style.setProperty("--mat-sys-primary", "rgb(16, 32, 48)");
    style.setProperty("--mat-sys-error", "#112233");
    try {
      fixture = createDiffFixture("a", "b");
      await fixture.whenStable();
      expect(mocks.defineTheme).toHaveBeenLastCalledWith(
        "zendiff",
        expect.objectContaining({
          colors: expect.objectContaining({
            "scrollbarSlider.background": "#aabbcc80",
            "diffEditor.insertedTextBackground": "#10203040",
            "diffEditor.removedTextBackground": "#11223340",
          }),
        }),
      );
    } finally {
      style.removeProperty("--mat-sys-outline");
      style.removeProperty("--mat-sys-primary");
      style.removeProperty("--mat-sys-error");
    }
  });
});
