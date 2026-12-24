import { TestBed } from "@angular/core/testing";
import { DiffDecorationKind, DiffSide } from "./diff-editor.component";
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

function diffHost(fixture: { nativeElement: unknown }): HTMLElement {
  const root = fixture.nativeElement;
  const el =
    root instanceof Element
      ? root.querySelector<HTMLElement>(".diff-editor")
      : null;
  if (!el) throw new Error("no diff editor host");
  return el;
}

async function setup() {
  const fixture = TestBed.createComponent(ZoneHostComponent);
  fixture.componentInstance.zones.set([
    { id: "t1", side: DiffSide.Modified, afterLine: 2, heightPx: 80 },
  ]);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", mocks.FakeResizeObserver);
  mocks.reset();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it("jumps to the next and previous change through the diff editor", async () => {
  const fixture = await setup();
  const editor = fixture.componentInstance.editor();
  editor.nextChange();
  editor.previousChange();
  expect(mocks.goToDiff.mock.calls).toEqual([["next"], ["previous"]]);
});

it("marks thread ranges per side and clears them when the list empties", async () => {
  const fixture = await setup();
  fixture.componentInstance.decorations.set([
    {
      id: "t1",
      side: DiffSide.Modified,
      startLine: 2,
      endLine: 3,
      kind: DiffDecorationKind.Thread,
    },
    {
      id: "t2",
      side: DiffSide.Original,
      startLine: 1,
      endLine: 1,
      kind: DiffDecorationKind.Outdated,
    },
  ]);
  fixture.detectChanges();
  await fixture.whenStable();

  const markers = (side: ReturnType<typeof mocks.getModifiedEditor>) =>
    side.collections.flatMap((c) => c.items);
  expect(markers(mocks.getModifiedEditor())).toEqual([
    expect.objectContaining({
      range: expect.objectContaining({
        startLineNumber: 2,
        endLineNumber: 3,
      }),
      options: expect.objectContaining({
        glyphMarginClassName: "diff-editor-thread-glyph",
      }),
    }),
  ]);
  expect(markers(mocks.getOriginalEditor())).toEqual([
    expect.objectContaining({
      options: expect.objectContaining({
        glyphMarginClassName: "diff-editor-thread-outdated-glyph",
      }),
    }),
  ]);

  fixture.componentInstance.decorations.set([]);
  fixture.detectChanges();
  await fixture.whenStable();
  expect(markers(mocks.getModifiedEditor())).toEqual([]);
});

it("reveals a zone, focuses its control, and reports unknown zones", async () => {
  const fixture = await setup();
  const editor = fixture.componentInstance.editor();
  const node = [...mocks.getModifiedEditor().zones.values()][0]?.domNode;
  if (!node) throw new Error("no zone");
  document.body.appendChild(node);
  const button = node.querySelector("button");

  expect(editor.revealZone("t1")).toBe(true);
  expect(document.activeElement).toBe(button);
  node.remove();
  expect(mocks.getModifiedEditor().revealLineInCenter).toHaveBeenCalledWith(2);
  expect(editor.revealZone("nope")).toBe(false);
});

describe("first render", () => {
  afterEach(() => vi.useRealTimers());

  it("hides a new editor until its first diff is painted", async () => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame"],
    });
    const fixture = await setup();
    const host = diffHost(fixture);
    expect(host.classList.contains("diff-editor--awaiting-diff")).toBe(true);
    mocks.emitDiffUpdated();
    await vi.advanceTimersByTimeAsync(40);
    expect(host.classList.contains("diff-editor--awaiting-diff")).toBe(false);
  });

  it("is not painted until the computed diff is painted", async () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame"] });
    const fixture = await setup();
    const editor = fixture.componentInstance.editor();
    expect(editor.painted()).toBe(false);
    mocks.emitDiffUpdated();
    await vi.advanceTimersByTimeAsync(40);
    expect(editor.painted()).toBe(true);
  });
});

describe("model swap", () => {
  const swap = async () => {
    const fixture = await setup();
    const host = diffHost(fixture);
    const painted = document.createElement("div");
    painted.textContent = "old diff";
    host.appendChild(painted);
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame"],
    });
    fixture.componentInstance.path.set("src/Other.java");
    fixture.componentInstance.modified.set("x\ny\n");
    fixture.detectChanges();
    for (let i = 0; i < 20; i++) {
      await Promise.resolve();
    }
    return host;
  };
  const hidden = (host: HTMLElement) =>
    host.classList.contains("diff-editor--awaiting-diff");

  afterEach(() => vi.useRealTimers());

  it("hides the editor until the diff of the new models is painted", async () => {
    const host = await swap();
    expect(hidden(host)).toBe(true);
    mocks.emitDiffUpdated();
    expect(hidden(host)).toBe(true);
    await vi.advanceTimersByTimeAsync(40);
    expect(hidden(host)).toBe(false);
  });

  it("does not reveal before the 10s safety fallback", async () => {
    const host = await swap();
    await vi.advanceTimersByTimeAsync(9_000);
    expect(hidden(host)).toBe(true);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(hidden(host)).toBe(false);
  });

  it("covers the swap with a copy of the old diff until the new one shows", async () => {
    const host = await swap();
    const snapshot = () =>
      host.parentElement?.querySelector(".diff-editor-snapshot");
    expect(snapshot()?.textContent).toBe("old diff");
    expect(snapshot()?.getAttribute("aria-hidden")).toBe("true");
    mocks.emitDiffUpdated();
    await vi.advanceTimersByTimeAsync(40);
    expect(snapshot()).toBeNull();
  });
});
