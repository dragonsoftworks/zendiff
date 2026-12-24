import { ErrorHandler } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MonacoLoader, STYLESHEET_LOADER } from "./monaco-loader";

const remeasureFonts = vi.fn();
vi.mock("monaco-editor/editor/editor.api.js", () => ({
  marker: "monaco",
  editor: { remeasureFonts: () => remeasureFonts() },
}));
vi.mock("monaco-editor/basic-languages/monaco.contribution.js", () => ({}));
vi.mock("monaco-editor/languages/features/json/register.js", () => ({}));

describe("MonacoLoader", () => {
  // The kit helper keeps a loaded sheet for the whole test environment, so a spec
  // that ran earlier would decide what this file sees.
  const loadStylesheet = vi.fn<(url: string) => Promise<void>>();

  beforeEach(() => {
    loadStylesheet.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [{ provide: STYLESHEET_LOADER, useValue: loadStylesheet }],
    });
  });

  afterEach(() => {
    remeasureFonts.mockClear();
    loadStylesheet.mockReset();
  });

  it("reports a stylesheet that fails and still loads Monaco", async () => {
    const report = vi.spyOn(TestBed.inject(ErrorHandler), "handleError");
    const failure = new Error("The stylesheet did not load");
    loadStylesheet.mockRejectedValue(failure);
    const loading = TestBed.inject(MonacoLoader).load();
    expect(await loading).toMatchObject({ marker: "monaco" });
    expect(report).toHaveBeenCalledExactlyOnceWith(failure);
  });

  it("imports Monaco once and hands every caller the same load", async () => {
    const loader = TestBed.inject(MonacoLoader);
    const first = loader.load();
    expect(loader.load()).toBe(first);
    expect(await first).toMatchObject({ marker: "monaco" });
  });

  it("links Monaco's stylesheet by absolute path", async () => {
    await TestBed.inject(MonacoLoader).load();
    expect(loadStylesheet).toHaveBeenCalledExactlyOnceWith("/monaco.css");
  });

  it("remeasures the fonts once Monaco and the code font are in", async () => {
    const load = vi.fn().mockResolvedValue([]);
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { load },
    });
    try {
      const loading = TestBed.inject(MonacoLoader).load();
      await loading;
      expect(load).toHaveBeenCalledWith('600 12px "JetBrains Mono"');
      expect(load).toHaveBeenCalledWith('800 12px "JetBrains Mono"');
      expect(remeasureFonts).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(document, "fonts");
    }
  });
});
