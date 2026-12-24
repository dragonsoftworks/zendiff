import { ErrorHandler } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MonacoLoader } from "../diff-editor/monaco-loader";
import {
  CodeBlockComponent,
  mapFenceLanguage,
  preformatted,
} from "./code-block.component";

describe("mapFenceLanguage", () => {
  const cases: ReadonlyArray<readonly [string, string]> = [
    ["ts", "typescript"],
    ["typescript", "typescript"],
    ["js", "javascript"],
    ["java", "java"],
    ["cs", "csharp"],
    ["csharp", "csharp"],
    ["json", "javascript"],
    ["yaml", "yaml"],
    ["yml", "yaml"],
    ["sql", "sql"],
    ["bash", "shell"],
    ["sh", "shell"],
    ["xml", "xml"],
    ["html", "html"],
    ["css", "css"],
    ["scss", "scss"],
    ["kotlin", "kotlin"],
    ["py", "python"],
    ["python", "python"],
  ];

  for (const [fence, monacoId] of cases) {
    it(`maps ${fence} to ${monacoId}`, () => {
      expect(mapFenceLanguage(fence)).toBe(monacoId);
    });
  }

  it("normalizes case and surrounding whitespace", () => {
    expect(mapFenceLanguage("  TS  ")).toBe("typescript");
    expect(mapFenceLanguage("YAML")).toBe("yaml");
    expect(mapFenceLanguage("Python")).toBe("python");
  });

  it("returns undefined for unknown or missing languages", () => {
    expect(mapFenceLanguage(undefined)).toBeUndefined();
    expect(mapFenceLanguage("")).toBeUndefined();
    expect(mapFenceLanguage("   ")).toBeUndefined();
    expect(mapFenceLanguage("unknown")).toBeUndefined();
    expect(mapFenceLanguage("toString")).toBeUndefined();
    expect(mapFenceLanguage("constructor")).toBeUndefined();
  });
});

describe("preformatted", () => {
  it("drops the trailing <br/> and makes NBSPs regular spaces", () => {
    const html =
      '<span class="mtk6">a&#160;b</span><br/><br/><span>&nbsp;c</span><br/>';
    expect(preformatted(html)).toBe(
      '<span class="mtk6">a b</span><br/><br/><span> c</span>',
    );
  });
});

function root(fixture: { nativeElement: unknown }): HTMLElement {
  if (!(fixture.nativeElement instanceof HTMLElement)) {
    throw new TypeError("no element");
  }
  return fixture.nativeElement;
}

function configureWithLoader(load: ReturnType<typeof vi.fn>): void {
  TestBed.configureTestingModule({
    imports: [CodeBlockComponent],
    providers: [{ provide: MonacoLoader, useValue: { load } }],
  });
}

describe("CodeBlockComponent highlighting", () => {
  afterEach(() => {
    document.documentElement.classList.remove("light");
  });

  it("renders plain text while Monaco loads, then highlights with colorize and defines theme", async () => {
    const defineTheme = vi.fn();
    const setTheme = vi.fn();
    const colorize = vi
      .fn()
      .mockResolvedValue(
        '<span class="mtk6">const</span><span class="mtk1">&nbsp;x&nbsp;=&nbsp;1;</span><br/>',
      );
    let resolveLoad!: (value: unknown) => void;
    const loadPromise = new Promise((resolve) => {
      resolveLoad = resolve;
    });
    configureWithLoader(vi.fn().mockReturnValue(loadPromise));

    const fixture = TestBed.createComponent(CodeBlockComponent);
    fixture.componentRef.setInput("text", "const x = 1;");
    fixture.componentRef.setInput("language", "ts");
    await fixture.whenStable();

    const el = root(fixture);
    expect(el.querySelector("pre code")?.textContent).toBe("const x = 1;");
    expect(el.querySelectorAll("pre code span").length).toBe(0);

    resolveLoad({ editor: { defineTheme, setTheme, colorize } });
    await loadPromise;
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();

    expect(defineTheme).toHaveBeenCalledWith(
      "zendiff",
      expect.objectContaining({ inherit: false }),
    );
    expect(setTheme).toHaveBeenCalledWith("zendiff");
    expect(colorize).toHaveBeenCalledWith("const x = 1;", "typescript", {});
    const spans = Array.from(el.querySelectorAll("pre code span"));
    expect(spans.map((s) => s.className)).toEqual(["mtk6", "mtk1"]);
    expect(el.querySelector("pre code")?.textContent).toBe("const x = 1;");
  });

  it("keeps unknown fence languages plain without loading Monaco", async () => {
    const load = vi.fn();
    configureWithLoader(load);

    const fixture = TestBed.createComponent(CodeBlockComponent);
    fixture.componentRef.setInput("text", "plain text");
    fixture.componentRef.setInput("language", "not-a-real-lang");
    await fixture.whenStable();

    expect(load).not.toHaveBeenCalled();
    const el = root(fixture);
    expect(el.querySelector("pre code")?.textContent).toBe("plain text");
    expect(el.querySelectorAll("pre code span").length).toBe(0);
  });
});

describe("CodeBlockComponent fallback and copy", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("falls back to plain text when colorize rejects", async () => {
    const colorize = vi.fn().mockRejectedValue(new Error("boom"));
    configureWithLoader(
      vi.fn().mockResolvedValue({
        editor: { defineTheme: vi.fn(), setTheme: vi.fn(), colorize },
      }),
    );

    const fixture = TestBed.createComponent(CodeBlockComponent);
    fixture.componentRef.setInput("text", "print(1)");
    fixture.componentRef.setInput("language", "py");
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();

    expect(colorize).toHaveBeenCalledWith("print(1)", "python", {});
    const el = root(fixture);
    expect(el.querySelector("pre code")?.textContent).toBe("print(1)");
    expect(el.querySelectorAll("pre code span").length).toBe(0);
  });

  it("copies plain text even after colorization", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    configureWithLoader(
      vi.fn().mockResolvedValue({
        editor: {
          defineTheme: vi.fn(),
          setTheme: vi.fn(),
          colorize: vi
            .fn()
            .mockResolvedValue(
              '<span class="mtk6">SELECT</span><span class="mtk1">&nbsp;1;</span><br/>',
            ),
        },
      }),
    );

    const fixture = TestBed.createComponent(CodeBlockComponent);
    fixture.componentRef.setInput("text", "SELECT 1;");
    fixture.componentRef.setInput("language", "sql");
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();

    const button = root(fixture).querySelector<HTMLButtonElement>(
      "dsw-copy-button button",
    );
    button?.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith("SELECT 1;");
  });
});

describe("CodeBlockComponent failed copy", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports a failed copy, shows the failed state and clears the reset timer on destroy", async () => {
    vi.useFakeTimers();
    try {
      const failure = new Error("denied");
      vi.stubGlobal("navigator", {
        clipboard: { writeText: vi.fn().mockRejectedValue(failure) },
      });
      const handleError = vi.fn();
      TestBed.configureTestingModule({
        providers: [{ provide: ErrorHandler, useValue: { handleError } }],
      });
      const fixture = TestBed.createComponent(CodeBlockComponent);
      fixture.componentRef.setInput("text", "x");
      fixture.detectChanges();

      fixture.nativeElement.querySelector("dsw-copy-button button").click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      expect(handleError).toHaveBeenCalledWith(failure);
      expect(
        root(fixture).querySelector('[aria-live="polite"]')?.textContent,
      ).toContain("Copy failed");
      fixture.destroy();
      // Work due now may still be queued; the reset timer is due later.
      await vi.advanceTimersByTimeAsync(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("CodeBlockComponent copy retry", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clears the previous copy outcome when retrying within the reset window", async () => {
    vi.useFakeTimers();
    try {
      const writeText = vi
        .fn()
        .mockRejectedValueOnce(new Error("denied"))
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error("denied again"));
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      TestBed.configureTestingModule({
        providers: [
          { provide: ErrorHandler, useValue: { handleError: vi.fn() } },
        ],
      });
      const fixture = TestBed.createComponent(CodeBlockComponent);
      fixture.componentRef.setInput("text", "x");
      fixture.detectChanges();
      const button = root(fixture).querySelector<HTMLButtonElement>(
        "dsw-copy-button button",
      );
      const status = () =>
        root(fixture).querySelector('[aria-live="polite"]')?.textContent ?? "";

      button?.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(status()).toContain("Copy failed");

      button?.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(status()).toContain("Copied");
      expect(status()).not.toContain("Copy failed");

      button?.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(status()).toContain("Copy failed");
      expect(status()).not.toContain("Copied");
      fixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
