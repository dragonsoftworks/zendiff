import { ErrorHandler } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MonacoLoader } from "../diff-editor/monaco-loader";
import {
  CodeBlockComponent,
  mapFenceLanguage,
  parseColorizedLines,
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

describe("parseColorizedLines", () => {
  it("parses Monaco token spans, decodes NBSP, and drops trailing <br/>", () => {
    const html =
      '<span class="mtk6">const</span><span class="mtk1">&nbsp;a</span><br/>' +
      '<span class="mtk6">let</span><span class="mtk1">&nbsp;b</span><br/>';
    expect(parseColorizedLines(html)).toEqual([
      [
        { className: "mtk6", text: "const" },
        { className: "mtk1", text: " a" },
      ],
      [
        { className: "mtk6", text: "let" },
        { className: "mtk1", text: " b" },
      ],
    ]);
  });

  it("preserves empty internal lines", () => {
    const html =
      '<span class="mtk1">a</span><br/><br/><span class="mtk1">b</span><br/>';
    expect(parseColorizedLines(html)).toEqual([
      [{ className: "mtk1", text: "a" }],
      [],
      [{ className: "mtk1", text: "b" }],
    ]);
  });
});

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

    const el = fixture.nativeElement as HTMLElement;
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
    const el = fixture.nativeElement as HTMLElement;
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
    const el = fixture.nativeElement as HTMLElement;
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

    const button = (
      fixture.nativeElement as HTMLElement
    ).querySelector<HTMLButtonElement>("button.copy");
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

      fixture.nativeElement.querySelector("button.copy").click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      expect(handleError).toHaveBeenCalledWith(failure);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector("[role=status]")
          ?.textContent,
      ).toContain("Copy failed");
      fixture.destroy();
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
      const button = fixture.nativeElement.querySelector(
        "button.copy",
      ) as HTMLButtonElement;
      const status = () =>
        (fixture.nativeElement as HTMLElement).querySelector("[role=status]")
          ?.textContent ?? "";

      button.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(status()).toContain("Copy failed");

      button.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(status()).toContain("Copied");
      expect(status()).not.toContain("Copy failed");

      button.click();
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
