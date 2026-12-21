import { TestBed } from "@angular/core/testing";
import { DiffMode, DiffSide } from "./diff-editor.component";
import { ZoneHostComponent, createMonacoHarness } from "./diff-editor.testing";
import type { MonacoTestHarness } from "./diff-editor.testing";

const ref = vi.hoisted(() => ({
  current: undefined as unknown as MonacoTestHarness,
}));

vi.mock("monaco-editor/editor/editor.api.js", () => ({
  editor: {
    remeasureFonts: () => undefined,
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
    MouseTargetType: {
      UNKNOWN: 0,
      GUTTER_GLYPH_MARGIN: 2,
      GUTTER_LINE_NUMBERS: 3,
      CONTENT_TEXT: 6,
    },
  },
  languages: { getLanguages: () => ref.current.getLanguages() },
  KeyCode: { Escape: 9 },
}));
vi.mock("monaco-editor/basic-languages/monaco.contribution.js", () => ({}));
vi.mock("monaco-editor/languages/features/json/register.js", () => ({}));

const mocks = createMonacoHarness();
ref.current = mocks;

describe("DiffEditorComponent view zones", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", mocks.FakeResizeObserver);
    mocks.reset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("projects a split zone once on its own side and resizes via ResizeObserver", async () => {
    mocks.setLineChanges([
      {
        originalStartLineNumber: 2,
        originalEndLineNumber: 2,
        modifiedStartLineNumber: 2,
        modifiedEndLineNumber: 4,
      },
    ]);
    const fixture = TestBed.createComponent(ZoneHostComponent);
    fixture.componentInstance.zones.set([
      { id: "t1", side: DiffSide.Modified, afterLine: 5, heightPx: 80 },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    const orig = mocks.getOriginalEditor();
    const mod = mocks.getModifiedEditor();
    const [modId, modZone] = [...mod.zones.entries()][0] ?? [];
    expect(
      modZone?.domNode.querySelector(".thread-card")?.textContent?.trim(),
    ).toBe("t1");
    expect(mod.zones.size).toBe(1);
    expect(orig.zones.size).toBe(0);

    const content = modZone?.domNode.querySelector(
      ".diff-editor-view-zone-content",
    );
    if (content) mocks.triggerResize(content, 142.3);
    expect(modZone?.heightInPx).toBe(143);
    expect(mod.layoutCalls).toContain(modId);
    expect(mocks.createDiffEditor).toHaveBeenCalledTimes(1);

    fixture.componentInstance.zones.set([]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(mod.zones.size).toBe(0);
    expect(orig.zones.size).toBe(0);
    expect(mocks.observedElements.size).toBe(0);
    fixture.destroy();
  });
});

describe("DiffEditorComponent unified view zones", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", mocks.FakeResizeObserver);
    mocks.reset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("moves original-side zones to modified editor in unified mode", async () => {
    const fixture = TestBed.createComponent(ZoneHostComponent);
    fixture.componentInstance.zones.set([
      { id: "orig-t", side: DiffSide.Original, afterLine: 4, heightPx: 60 },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    mocks.setLineChanges([
      {
        originalStartLineNumber: 2,
        originalEndLineNumber: 2,
        modifiedStartLineNumber: 2,
        modifiedEndLineNumber: 5,
      },
    ]);
    mocks.emitDiffUpdated();
    expect(mocks.getModifiedEditor().zones.size).toBe(0);
    expect(
      [...mocks.getOriginalEditor().zones.values()][0]?.afterLineNumber,
    ).toBe(4);

    fixture.componentInstance.mode.set(DiffMode.Unified);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(mocks.getOriginalEditor().zones.size).toBe(0);
    expect(mocks.getModifiedEditor().zones.size).toBe(1);
    const unified = [...mocks.getModifiedEditor().zones.values()][0];
    expect(
      unified?.domNode.querySelector(".thread-card")?.textContent?.trim(),
    ).toBe("orig-t");
    expect(unified?.afterLineNumber).toBe(7);
    fixture.destroy();
  });
});

describe("DiffEditorComponent view zone height", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", mocks.FakeResizeObserver);
    mocks.reset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("grows the zone to content that overflows the observed box", async () => {
    const fixture = TestBed.createComponent(ZoneHostComponent);
    fixture.componentInstance.zones.set([
      { id: "t1", side: DiffSide.Modified, afterLine: 5, heightPx: 80 },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    const modZone = [...mocks.getModifiedEditor().zones.values()][0];
    const content = modZone?.domNode.querySelector(
      ".diff-editor-view-zone-content",
    );
    if (!content) throw new Error("no zone content");
    Object.defineProperty(content, "scrollHeight", { value: 210.4 });
    mocks.triggerResize(content, 200);
    expect(modZone?.heightInPx).toBe(211);
    fixture.destroy();
  });
});

describe("DiffEditorComponent view zone clicks", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", mocks.FakeResizeObserver);
    mocks.reset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps mouse presses inside a zone away from Monaco, which would take the focus", async () => {
    const fixture = TestBed.createComponent(ZoneHostComponent);
    fixture.componentInstance.zones.set([
      { id: "t1", side: DiffSide.Modified, afterLine: 5, heightPx: 80 },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    const modZone = [...mocks.getModifiedEditor().zones.values()][0];
    const content = modZone?.domNode.querySelector(
      ".diff-editor-view-zone-content",
    );
    if (!content || !modZone) throw new Error("no zone content");
    const reachedEditor = vi.fn();
    modZone.domNode.addEventListener("mousedown", reachedEditor);
    content.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    expect(reachedEditor).not.toHaveBeenCalled();
    fixture.destroy();
  });
});
