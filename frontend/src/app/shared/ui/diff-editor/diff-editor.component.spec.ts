import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { DiffEditorComponent } from "./diff-editor.component";

const mocks = vi.hoisted(() => {
  const calls: string[] = [];
  const models: {
    value: string;
    getValue: () => string;
    setValue: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
  }[] = [];
  const createModel = vi.fn((value: string) => {
    const model = {
      value,
      getValue: () => model.value,
      setValue: vi.fn((v: string) => {
        model.value = v;
      }),
      dispose: vi.fn(() => calls.push("model")),
    };
    models.push(model);
    return model;
  });
  const createDiffEditor = vi.fn(() => ({
    setModel: vi.fn(),
    updateOptions: vi.fn(),
    getOriginalEditor: () => ({ getModel: () => models[0] }),
    getModifiedEditor: () => ({ getModel: () => models[1] }),
    dispose: vi.fn(() => calls.push("editor")),
  }));
  const setModelLanguage = vi.fn();
  const defineTheme = vi.fn();
  const setTheme = vi.fn();
  return {
    calls,
    models,
    createModel,
    createDiffEditor,
    setModelLanguage,
    defineTheme,
    setTheme,
  };
});

vi.mock("monaco-editor/editor/editor.api.js", () => ({
  editor: {
    createModel: mocks.createModel,
    createDiffEditor: mocks.createDiffEditor,
    setModelLanguage: mocks.setModelLanguage,
    defineTheme: mocks.defineTheme,
    setTheme: mocks.setTheme,
  },
}));
vi.mock("monaco-editor/basic-languages/monaco.contribution.js", () => ({}));

function create(original: string, modified: string, language = "plaintext") {
  const fixture = TestBed.createComponent(DiffEditorComponent);
  fixture.componentRef.setInput("original", original);
  fixture.componentRef.setInput("modified", modified);
  fixture.componentRef.setInput("language", language);
  fixture.detectChanges();
  return fixture;
}

describe("DiffEditorComponent", () => {
  beforeEach(() => {
    mocks.calls.length = 0;
    mocks.models.length = 0;
    mocks.createModel.mockClear();
    mocks.createDiffEditor.mockClear();
    mocks.setModelLanguage.mockClear();
    mocks.defineTheme.mockClear();
    mocks.setTheme.mockClear();
  });

  it("creates a diff editor from the original and modified inputs", async () => {
    const fixture = create("a\nb\n", "a\nc\n", "java");
    await fixture.whenStable();

    expect(mocks.createDiffEditor).toHaveBeenCalledTimes(1);
    expect(mocks.createModel).toHaveBeenCalledWith("a\nb\n", "java");
    expect(mocks.createModel).toHaveBeenCalledWith("a\nc\n", "java");
    expect(mocks.createDiffEditor).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ readOnly: true, renderSideBySide: true }),
    );
    fixture.destroy();
  });

  it("updates the models and options when the inputs change", async () => {
    const fixture = create("a", "b", "java");
    await fixture.whenStable();

    fixture.componentRef.setInput("modified", "c");
    fixture.componentRef.setInput("language", "xml");
    fixture.componentRef.setInput("sideBySide", false);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(mocks.createDiffEditor).toHaveBeenCalledTimes(1);
    expect(mocks.models[0]?.setValue).not.toHaveBeenCalled();
    expect(mocks.models[1]?.setValue).toHaveBeenCalledWith("c");
    expect(mocks.setModelLanguage).toHaveBeenCalledWith(mocks.models[1], "xml");
    const editor = mocks.createDiffEditor.mock.results[0]?.value;
    expect(editor.updateOptions).toHaveBeenLastCalledWith({
      renderSideBySide: false,
    });
    fixture.destroy();
  });

  it("disposes the editor, then the models, on destroy", async () => {
    const fixture = create("a", "b");
    await fixture.whenStable();

    fixture.destroy();

    expect(mocks.calls).toEqual(["editor", "model", "model"]);
    expect(mocks.models.every((m) => m.dispose.mock.calls.length === 1)).toBe(
      true,
    );
  });

  it("creates nothing when destroyed before Monaco has loaded", async () => {
    const fixture = create("a", "b");
    fixture.destroy();
    await fixture.whenStable();

    expect(mocks.createDiffEditor).not.toHaveBeenCalled();
    expect(mocks.createModel).not.toHaveBeenCalled();
  });
});

describe("DiffEditorComponent theme", () => {
  let fixture: ComponentFixture<DiffEditorComponent> | undefined;

  afterEach(() => {
    document.documentElement.classList.remove("light");
    fixture?.destroy();
  });

  it("redefines the theme when html.light changes", async () => {
    fixture = create("a", "b");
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
      fixture = create("a", "b");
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

  it("renders the load error paragraph with role alert", () => {
    fixture = create("a", "b");
    (
      fixture.componentInstance as unknown as {
        failed: { set: (v: boolean) => void };
      }
    ).failed.set(true);
    fixture.detectChanges();
    const error = fixture.nativeElement.querySelector(
      ".diff-error",
    ) as HTMLElement | null;
    expect(error?.getAttribute("role")).toBe("alert");
  });
});
