import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PendingTasks,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from "@angular/core";
import type { ElementRef } from "@angular/core";
import type * as Monaco from "monaco-editor/editor/editor.api.js";

/**
 * Monaco reads `globalThis.MonacoEnvironment` when its module first loads, so the
 * worker factory is installed here, before the lazy import below resolves. Workers
 * are bundled as same-origin ESM chunks (`new URL(..., import.meta.url)`), never
 * `blob:` and never a CDN, so the desktop CSP (`worker-src 'self'` through
 * `default-src 'self'`) allows them.
 */
globalThis.MonacoEnvironment = {
  getWorker(): Worker {
    return new Worker(new URL("./editor.worker.ts", import.meta.url), {
      type: "module",
    });
  },
};

/**
 * A diff view backed by Monaco. It lazy-loads the editor and its workers, creates
 * a read-only side-by-side (or inline) diff of `original` against `modified` for
 * the given `language`, and disposes every Monaco object on destroy.
 */
@Component({
  selector: "app-diff-editor",
  template: `
    @if (failed()) {
      <p class="diff-error" role="alert" i18n="@@diffEditor.loadFailed">
        The diff editor could not be loaded.
      </p>
    } @else {
      <div class="diff-editor" #host></div>
    }
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      height: 100%;
      min-height: 200px;
      overflow: hidden;
    }
    .diff-editor {
      position: absolute;
      inset: 0;
    }
    .diff-error {
      padding: 16px;
      color: var(--mat-sys-error);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiffEditorComponent {
  readonly original = input.required<string>();
  readonly modified = input.required<string>();
  readonly language = input("plaintext");
  readonly sideBySide = input(true);

  private readonly host = viewChild.required<ElementRef<HTMLElement>>("host");
  private readonly destroyRef = inject(DestroyRef);

  private editor: Monaco.editor.IStandaloneDiffEditor | undefined;
  private readonly models: Monaco.editor.ITextModel[] = [];
  private readonly pendingTasks = inject(PendingTasks);
  private readonly monacoPromise: Promise<typeof Monaco>;
  private destroyed = false;

  /** True when the Monaco import failed; the template shows an error instead of the editor. */
  protected readonly failed = signal(false);

  constructor() {
    this.monacoPromise = this.loadMonaco();
    this.destroyRef.onDestroy(() => this.dispose());
    effect(() => {
      const original = this.original();
      const modified = this.modified();
      const language = this.language();
      const sideBySide = this.sideBySide();
      void this.pendingTasks.run(() =>
        this.render(original, modified, language, sideBySide),
      );
    });
  }

  private async loadMonaco(): Promise<typeof Monaco> {
    const monaco = await import("monaco-editor/editor/editor.api.js");
    // Registers the tokenizers (Java included) the `language` input relies on.
    await import("monaco-editor/basic-languages/monaco.contribution.js");
    if (!this.destroyed) {
      this.followTheme(monaco);
    }
    return monaco;
  }

  /** Defines the dark and light themes from the palette and switches them with `html.light`. */
  private followTheme(monaco: typeof Monaco): void {
    const root = document.documentElement;
    const apply = (): void => {
      const light = root.classList.contains("light");
      const style = getComputedStyle(root);
      const color = (name: string): string =>
        style.getPropertyValue(name).trim();
      monaco.editor.defineTheme("zendiff", {
        base: light ? "vs" : "vs-dark",
        inherit: true,
        rules: [],
        colors: {
          "editor.background": color("--mat-sys-surface"),
          "editor.foreground": color("--mat-sys-on-surface"),
          "editorGutter.background": color("--mat-sys-surface"),
          "editorLineNumber.foreground": color("--mat-sys-on-surface-variant"),
          "editor.lineHighlightBackground": color(
            "--mat-sys-surface-container-low",
          ),
          "editor.selectionBackground": color("--mat-sys-primary-container"),
          "editorWidget.background": color("--mat-sys-surface-container"),
          "scrollbarSlider.background": withAlpha(
            color("--mat-sys-outline"),
            "80",
          ),
          "diffEditor.insertedTextBackground": withAlpha(
            color("--mat-sys-primary"),
            "40",
          ),
          "diffEditor.removedTextBackground": withAlpha(
            color("--mat-sys-error"),
            "40",
          ),
          "diffEditor.insertedLineBackground": color("--app-diff-add"),
          "diffEditor.removedLineBackground": color("--app-diff-remove"),
        },
      });
      monaco.editor.setTheme("zendiff");
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  private async render(
    original: string,
    modified: string,
    language: string,
    sideBySide: boolean,
  ): Promise<void> {
    let monaco: typeof Monaco;
    try {
      monaco = await this.monacoPromise;
    } catch {
      // The import rejected: show the error state instead of an unhandled rejection.
      if (!this.destroyed) {
        this.failed.set(true);
      }
      return;
    }
    // Monaco loads asynchronously: the component may be gone by the time it arrives.
    if (this.destroyed) {
      return;
    }
    if (!this.editor) {
      this.editor = this.create(
        monaco,
        original,
        modified,
        language,
        sideBySide,
      );
    } else {
      this.update(
        this.editor,
        monaco,
        original,
        modified,
        language,
        sideBySide,
      );
    }
  }

  private create(
    monaco: typeof Monaco,
    original: string,
    modified: string,
    language: string,
    sideBySide: boolean,
  ): Monaco.editor.IStandaloneDiffEditor {
    const originalModel = monaco.editor.createModel(original, language);
    const modifiedModel = monaco.editor.createModel(modified, language);
    this.models.push(originalModel, modifiedModel);
    const editor = monaco.editor.createDiffEditor(this.host().nativeElement, {
      automaticLayout: true,
      scrollBeyondLastLine: false,
      readOnly: true,
      renderSideBySide: sideBySide,
    });
    editor.setModel({ original: originalModel, modified: modifiedModel });
    return editor;
  }

  private update(
    editor: Monaco.editor.IStandaloneDiffEditor,
    monaco: typeof Monaco,
    original: string,
    modified: string,
    language: string,
    sideBySide: boolean,
  ): void {
    editor.updateOptions({ renderSideBySide: sideBySide });
    const originalModel = editor.getOriginalEditor().getModel();
    if (originalModel) {
      if (originalModel.getValue() !== original) {
        originalModel.setValue(original);
      }
      monaco.editor.setModelLanguage(originalModel, language);
    }
    const modifiedModel = editor.getModifiedEditor().getModel();
    if (modifiedModel) {
      if (modifiedModel.getValue() !== modified) {
        modifiedModel.setValue(modified);
      }
      monaco.editor.setModelLanguage(modifiedModel, language);
    }
  }

  private dispose(): void {
    this.destroyed = true;
    // The editor goes first: it still shows the models.
    this.editor?.dispose();
    this.editor = undefined;
    for (const model of this.models.splice(0)) {
      model.dispose();
    }
  }
}

function withAlpha(raw: string, alphaHex: string): string {
  const s = raw.trim();
  const short = /^#([0-9a-f]{3})$/i.exec(s);
  if (short?.[1]) {
    const [r, g, b] = short[1].split("");
    return `#${r}${r}${g}${g}${b}${b}${alphaHex}`;
  }
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
  if (hex?.[1]) return `#${hex[1]}${alphaHex}`;
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(s);
  if (!rgb) return s;
  const h = (v: string | undefined) =>
    Math.min(255, Number(v ?? 0))
      .toString(16)
      .padStart(2, "0");
  return `#${h(rgb[1])}${h(rgb[2])}${h(rgb[3])}${alphaHex}`;
}
