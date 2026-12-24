import { ErrorHandler } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MonacoLoader } from "./monaco-loader";

const remeasureFonts = vi.fn();
vi.mock("monaco-editor/editor/editor.api.js", () => ({
  marker: "monaco",
  editor: { remeasureFonts: () => remeasureFonts() },
}));
vi.mock("monaco-editor/basic-languages/monaco.contribution.js", () => ({}));
vi.mock("monaco-editor/languages/features/json/register.js", () => ({}));

describe("MonacoLoader", () => {
  afterEach(() => {
    remeasureFonts.mockClear();
  });

  // First on purpose: the kit helper keeps a loaded sheet, so only the first link of the file can fail.
  it("reports a stylesheet that fails and still loads Monaco", async () => {
    const report = vi.spyOn(TestBed.inject(ErrorHandler), "handleError");
    const loading = TestBed.inject(MonacoLoader).load();
    document.head
      .querySelector('link[href$="/monaco.css"]')
      ?.dispatchEvent(new Event("error"));
    expect(await loading).toMatchObject({ marker: "monaco" });
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("imports Monaco once and hands every caller the same load", async () => {
    const loader = TestBed.inject(MonacoLoader);
    const first = loader.load();
    expect(loader.load()).toBe(first);
    expect(await first).toMatchObject({ marker: "monaco" });
  });

  it("links Monaco's stylesheet by absolute path", async () => {
    await TestBed.inject(MonacoLoader).load();
    const link = document.head.querySelector<HTMLLinkElement>(
      'link[href$="/monaco.css"]',
    );
    expect(link?.rel).toBe("stylesheet");
    expect(link?.href).toBe(new URL("/monaco.css", location.origin).href);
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
