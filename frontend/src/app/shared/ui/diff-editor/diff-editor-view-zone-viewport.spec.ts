import { TestBed } from "@angular/core/testing";
import { DiffMode, DiffSide } from "./diff-editor.component";
import {
  bindSideViewport,
  visibleZoneWidth,
} from "./diff-editor-view-zone-viewport";
import type {
  SideViewport,
  ViewportEditor,
} from "./diff-editor-view-zone-viewport";
import { ZoneHostComponent, createMonacoHarness } from "./diff-editor.testing";
import type { MonacoTestHarness } from "./diff-editor.testing";

const ref = vi.hoisted(() => {
  let harness: MonacoTestHarness | undefined;
  return {
    set: (next: MonacoTestHarness) => (harness = next),
    get current(): MonacoTestHarness {
      if (!harness) throw new Error("no Monaco harness");
      return harness;
    },
  };
});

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
ref.set(mocks);

describe("view-zone viewport helpers", () => {
  it("computes visible width as contentWidth minus scrollbar, clamped to zero", () => {
    expect(
      visibleZoneWidth({ contentWidth: 640, verticalScrollbarWidth: 14 }),
    ).toBe(626);
    expect(
      visibleZoneWidth({ contentWidth: 10, verticalScrollbarWidth: 14 }),
    ).toBe(0);
  });

  it("reports the first viewport, then layout and sideways scroll changes", () => {
    let layout: Parameters<ViewportEditor["onDidLayoutChange"]>[0] | undefined;
    let scroll: Parameters<ViewportEditor["onDidScrollChange"]>[0] | undefined;
    const dispose = vi.fn();
    const editor: ViewportEditor = {
      getLayoutInfo: () => ({ contentWidth: 500, verticalScrollbarWidth: 14 }),
      getScrollLeft: () => 0,
      onDidLayoutChange: (listener) => {
        layout = listener;
        return { dispose };
      },
      onDidScrollChange: (listener) => {
        scroll = listener;
        return { dispose };
      },
    };
    const changes: SideViewport[] = [];
    const disposables = bindSideViewport(editor, (next) => changes.push(next));

    scroll?.({ scrollLeft: 20, scrollLeftChanged: false });
    scroll?.({ scrollLeft: 20, scrollLeftChanged: true });
    layout?.({ contentWidth: 400, verticalScrollbarWidth: 10 });

    expect(changes).toEqual([
      { width: 486, scrollLeft: 0 },
      { width: 486, scrollLeft: 20 },
      { width: 390, scrollLeft: 20 },
    ]);
    for (const disposable of disposables) disposable.dispose();
    expect(dispose).toHaveBeenCalledTimes(2);
  });
});

describe("DiffEditorComponent view zone viewport bindings", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", mocks.FakeResizeObserver);
    mocks.reset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("binds each side's width and offset on the host and marks each zone with its side", async () => {
    const fixture = TestBed.createComponent(ZoneHostComponent);
    fixture.componentInstance.zones.set([
      { id: "orig-1", side: DiffSide.Original, afterLine: 2 },
      { id: "mod-1", side: DiffSide.Modified, afterLine: 3 },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    const root: unknown = fixture.nativeElement;
    const host =
      root instanceof Element
        ? root.querySelector<HTMLElement>("app-diff-editor")
        : null;
    const value = (name: string) => host?.style.getPropertyValue(name);
    const content = () =>
      [mocks.getOriginalEditor(), mocks.getModifiedEditor()]
        .flatMap((side) => [...side.zones.values()])
        .find((zone) => zone.domNode.dataset["zoneId"] === "orig-1")
        ?.domNode.querySelector<HTMLElement>(".diff-editor-view-zone-content");

    expect(value("--app-diff-original-width")).toBe("586px");
    expect(value("--app-diff-modified-width")).toBe("586px");
    expect(value("--app-diff-modified-offset")).toBe("");
    expect(content()?.dataset["side"]).toBe(DiffSide.Original);

    const modified = mocks.getModifiedEditor().handlers;
    modified.layout.forEach((listener) =>
      listener({ contentWidth: 500, verticalScrollbarWidth: 10 }),
    );
    modified.scroll.forEach((listener) =>
      listener({ scrollLeft: 90, scrollLeftChanged: true }),
    );
    await fixture.whenStable();
    expect(value("--app-diff-modified-width")).toBe("490px");
    expect(value("--app-diff-modified-offset")).toBe("90px");
    expect(value("--app-diff-original-width")).toBe("586px");
    expect(value("--app-diff-original-offset")).toBe("");

    fixture.componentInstance.mode.set(DiffMode.Unified);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(content()?.dataset["side"]).toBe(DiffSide.Modified);
    fixture.destroy();
  });
});
