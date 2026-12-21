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
    document.head.querySelector('link[href="/monaco.css"]')?.remove();
    remeasureFonts.mockClear();
  });

  it("imports Monaco once and hands every caller the same load", async () => {
    const loader = TestBed.inject(MonacoLoader);
    const first = loader.load();
    expect(loader.load()).toBe(first);
    expect(await first).toMatchObject({ marker: "monaco" });
  });

  it("links Monaco's stylesheet by absolute URL, ahead of the app's own", async () => {
    await TestBed.inject(MonacoLoader).load();
    const link = document.head.querySelector<HTMLLinkElement>(
      'link[href="/monaco.css"]',
    );
    expect(link).not.toBeNull();
    expect(link?.rel).toBe("stylesheet");
    expect(document.head.firstElementChild).toBe(link);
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
