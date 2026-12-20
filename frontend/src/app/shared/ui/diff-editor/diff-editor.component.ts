import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PendingTasks,
  TemplateRef,
  ViewContainerRef,
  ViewEncapsulation,
  contentChild,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import type { ElementRef } from "@angular/core";
import type * as Monaco from "monaco-editor/editor/editor.api.js";
import { followTheme } from "./diff-editor-theme";
import {
  DiffModelCache,
  detectLanguageFromPath,
} from "./diff-editor-model-cache";
import {
  DiffMode,
  DiffSide,
  DiffViewZoneManager,
} from "./diff-editor-view-zones";
import type { DiffViewZone, DiffZoneTemplate } from "./diff-editor-view-zones";

export { DiffMode, DiffSide };

/** What a gutter decoration marks. */
export enum DiffDecorationKind {
  Thread = "thread",
  Outdated = "outdated",
}

/** A gutter and line marker over `startLine..endLine` (1-based, inclusive) of one side. */
export interface DiffDecoration {
  readonly id: string;
  readonly side: DiffSide;
  readonly startLine: number;
  readonly endLine: number;
  readonly kind: DiffDecorationKind;
}

const DECORATION_CLASS: Record<DiffDecorationKind, string> = {
  [DiffDecorationKind.Thread]: "diff-editor-thread",
  [DiffDecorationKind.Outdated]: "diff-editor-thread-outdated",
};
export type { DiffViewZone, DiffZoneTemplate };

export interface DiffLineClick {
  readonly side: DiffSide;
  readonly line: number;
}

export interface DiffLineSelection {
  readonly side: DiffSide;
  readonly startLine: number;
  readonly endLine: number;
}

interface RenderRequest {
  readonly original: string;
  readonly modified: string;
  readonly path: string;
  readonly modelKey: string | undefined;
  readonly language: string | undefined;
  readonly mode: DiffMode;
  readonly readOnly: boolean;
  readonly ignoreTrimWhitespace: boolean;
  readonly maxCacheEntries: number;
}

interface AppliedOptions {
  mode: DiffMode;
  readOnly: boolean;
  ignoreTrimWhitespace: boolean;
}

const DEFAULT_MODEL_CACHE_SIZE = 12;
const MAX_DIFF_COMPUTATION_MS = 1000;
const HIDE_UNCHANGED_REGIONS = {
  enabled: true,
  contextLineCount: 3,
  minimumLineCount: 3,
  revealLineCount: 20,
} as const;
const ADD_GLYPH_CLASS = "diff-editor-add-glyph";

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
 * Generic diff view backed by Monaco. Lazy-loads Monaco and its workers, reuses
 * a single diff editor instance across files with an LRU model cache, supports
 * unified/split mode, projects Angular templates into aligned view zones, and
 * disposes every resource on destroy.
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
    app-diff-editor {
      display: block;
      position: relative;
      height: 100%;
      min-height: 200px;
      overflow: hidden;
    }
    app-diff-editor .diff-editor {
      position: absolute;
      inset: 0;
    }
    app-diff-editor .diff-error {
      padding: 16px;
      color: var(--mat-sys-error);
    }
    app-diff-editor .diff-editor-add-glyph {
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    app-diff-editor .diff-editor-add-glyph::before {
      content: "+";
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      border-radius: 2px;
      font-size: 13px;
      font-weight: 600;
      line-height: 1;
      color: var(--mat-sys-on-primary);
      background: var(--mat-sys-primary);
    }
    app-diff-editor .diff-editor-thread-glyph {
      border-left: 3px solid var(--mat-sys-primary);
      margin-left: 2px;
    }
    app-diff-editor .diff-editor-thread-outdated-glyph {
      border-left: 3px dashed var(--mat-sys-outline);
      margin-left: 2px;
    }
    app-diff-editor .diff-editor-thread-line {
      background: color-mix(in srgb, var(--mat-sys-primary) 10%, transparent);
    }
    app-diff-editor .diff-editor-thread-outdated-line {
      background: color-mix(in srgb, var(--mat-sys-outline) 10%, transparent);
    }
    app-diff-editor .diff-editor-view-zone {
      width: 100%;
      overflow: visible;
    }
    app-diff-editor .diff-editor-view-zone-content {
      max-width: 100%;
      box-sizing: border-box;
      display: flow-root;
    }
    app-diff-editor .diff-editor-view-zone-spacer {
      width: 100%;
      pointer-events: none;
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiffEditorComponent {
  readonly original = input.required<string>();
  readonly modified = input.required<string>();
  readonly path = input("");
  readonly modelKey = input<string>();
  readonly language = input<string>();
  readonly mode = input<DiffMode>(DiffMode.Split);
  readonly readOnly = input(true);
  readonly ignoreTrimWhitespace = input(false);
  readonly maxCacheEntries = input(DEFAULT_MODEL_CACHE_SIZE);
  readonly zones = input<readonly DiffViewZone[]>([]);

  readonly decorations = input<readonly DiffDecoration[]>([]);

  readonly zoneTemplate = contentChild<DiffZoneTemplate>(TemplateRef);

  readonly lineClicked = output<DiffLineClick>();
  readonly lineRangeSelected = output<DiffLineSelection>();

  private readonly host = viewChild.required<ElementRef<HTMLElement>>("host");
  private readonly destroyRef = inject(DestroyRef);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly viewContainerRef = inject(ViewContainerRef);

  private readonly modelCache = new DiffModelCache();
  private readonly listeners: Monaco.IDisposable[] = [];
  private readonly hoverDecorations = new Map<
    DiffSide,
    Monaco.editor.IEditorDecorationsCollection
  >();
  private readonly markerDecorations = new Map<
    DiffSide,
    Monaco.editor.IEditorDecorationsCollection
  >();
  private readonly monacoPromise: Promise<typeof Monaco>;

  private editor: Monaco.editor.IStandaloneDiffEditor | undefined;
  private zoneManager: DiffViewZoneManager | undefined;
  private activeKey: string | undefined;
  private appliedOptions: AppliedOptions | undefined;
  private lastSelectionKey: string | undefined;
  private destroyed = false;

  /** True when the Monaco import failed; the template shows an error instead of the editor. */
  protected readonly failed = signal(false);

  constructor() {
    this.monacoPromise = this.loadMonaco();
    this.destroyRef.onDestroy(() => this.dispose());

    effect(() => {
      const request: RenderRequest = {
        original: this.original(),
        modified: this.modified(),
        path: this.path(),
        modelKey: this.modelKey(),
        language: this.language(),
        mode: this.mode(),
        readOnly: this.readOnly(),
        ignoreTrimWhitespace: this.ignoreTrimWhitespace(),
        maxCacheEntries: this.maxCacheEntries(),
      };
      void this.pendingTasks.run(() => this.render(request));
    });

    effect(() => {
      const zones = this.zones();
      const template = this.zoneTemplate();
      if (this.zoneManager && !this.destroyed) {
        this.zoneManager.sync(zones, untracked(this.mode), template);
      }
    });

    effect(() => {
      this.applyDecorations(this.decorations());
    });
  }

  /** Jumps to the next change of the diff. */
  nextChange(): void {
    this.editor?.goToDiff("next");
  }

  /** Jumps to the previous change of the diff. */
  previousChange(): void {
    this.editor?.goToDiff("previous");
  }

  /** Scrolls the view zone `id` into view and focuses it. False when it is not shown. */
  revealZone(id: string): boolean {
    return this.zoneManager?.reveal(id) ?? false;
  }

  private applyDecorations(decorations: readonly DiffDecoration[]): void {
    for (const [side, collection] of this.markerDecorations) {
      collection.set(
        decorations
          .filter((d) => d.side === side)
          .map((d) => ({
            range: {
              startLineNumber: d.startLine,
              startColumn: 1,
              endLineNumber: Math.max(d.startLine, d.endLine),
              endColumn: 1,
            },
            options: {
              isWholeLine: true,
              glyphMarginClassName: `${DECORATION_CLASS[d.kind]}-glyph`,
              className: `${DECORATION_CLASS[d.kind]}-line`,
            },
          })),
      );
    }
  }

  private async loadMonaco(): Promise<typeof Monaco> {
    const monaco = await import("monaco-editor/editor/editor.api.js");
    // Registers the tokenizers (Java included) the language detection relies on.
    await import("monaco-editor/basic-languages/monaco.contribution.js");
    if (!this.destroyed) {
      followTheme(monaco, this.destroyRef);
    }
    return monaco;
  }

  private async render(request: RenderRequest): Promise<void> {
    let monaco: typeof Monaco;
    try {
      monaco = await this.monacoPromise;
    } catch {
      if (!this.destroyed) {
        this.failed.set(true);
      }
      return;
    }
    if (this.destroyed) {
      return;
    }

    const key = request.modelKey ?? request.path;
    const explicitLang = request.language?.trim();
    const resolvedLanguage =
      explicitLang && explicitLang.length > 0
        ? explicitLang
        : detectLanguageFromPath(monaco, request.path);

    if (!this.editor) {
      this.createEditor(monaco, key, resolvedLanguage, request);
      return;
    }
    this.updateEditor(monaco, key, resolvedLanguage, request);
  }

  private createEditor(
    monaco: typeof Monaco,
    key: string,
    language: string,
    request: RenderRequest,
  ): void {
    const { entry, evicted } = this.modelCache.acquire(monaco, {
      key,
      original: request.original,
      modified: request.modified,
      language,
      maxEntries: request.maxCacheEntries,
    });
    const editor = monaco.editor.createDiffEditor(this.host().nativeElement, {
      automaticLayout: true,
      scrollBeyondLastLine: false,
      readOnly: request.readOnly,
      renderSideBySide: request.mode === DiffMode.Split,
      maxComputationTime: MAX_DIFF_COMPUTATION_MS,
      hideUnchangedRegions: { ...HIDE_UNCHANGED_REGIONS },
      ignoreTrimWhitespace: request.ignoreTrimWhitespace,
      renderOverviewRuler: true,
      glyphMargin: true,
    });
    editor.setModel({ original: entry.original, modified: entry.modified });
    this.editor = editor;
    this.activeKey = key;
    this.appliedOptions = {
      mode: request.mode,
      readOnly: request.readOnly,
      ignoreTrimWhitespace: request.ignoreTrimWhitespace,
    };
    this.disposeModels(evicted);

    this.zoneManager = new DiffViewZoneManager(editor, this.viewContainerRef);
    this.wireSideEvents(monaco, editor.getOriginalEditor(), DiffSide.Original);
    this.wireSideEvents(monaco, editor.getModifiedEditor(), DiffSide.Modified);
    if (typeof editor.onDidUpdateDiff === "function") {
      this.listeners.push(
        editor.onDidUpdateDiff(() => this.zoneManager?.syncSpacerPositions()),
      );
    }
    this.zoneManager.sync(
      untracked(this.zones),
      request.mode,
      untracked(this.zoneTemplate),
    );
    this.applyDecorations(untracked(this.decorations));
  }

  private updateEditor(
    monaco: typeof Monaco,
    key: string,
    language: string,
    request: RenderRequest,
  ): void {
    const editor = this.editor;
    if (!editor) {
      return;
    }
    const modeChanged = this.syncOptions(editor, request);
    const keyChanged = this.activeKey !== key;
    const { entry, evicted } = this.modelCache.acquire(monaco, {
      key,
      original: request.original,
      modified: request.modified,
      language,
      maxEntries: request.maxCacheEntries,
      activeKey: key,
    });

    if (keyChanged) {
      editor.setModel({ original: entry.original, modified: entry.modified });
      this.activeKey = key;
      this.lastSelectionKey = undefined;
      this.clearHoverGlyphs();
    }
    this.disposeModels(evicted);

    if (modeChanged && this.zoneManager) {
      this.zoneManager.sync(
        untracked(this.zones),
        request.mode,
        untracked(this.zoneTemplate),
      );
    }
  }

  private syncOptions(
    editor: Monaco.editor.IStandaloneDiffEditor,
    request: RenderRequest,
  ): boolean {
    const prev = this.appliedOptions;
    const patch: Monaco.editor.IDiffEditorOptions = {};
    let changed = false;
    let modeChanged = false;

    if (!prev || prev.mode !== request.mode) {
      patch.renderSideBySide = request.mode === DiffMode.Split;
      changed = true;
      modeChanged = true;
    }
    if (!prev || prev.readOnly !== request.readOnly) {
      patch.readOnly = request.readOnly;
      changed = true;
    }
    if (!prev || prev.ignoreTrimWhitespace !== request.ignoreTrimWhitespace) {
      patch.ignoreTrimWhitespace = request.ignoreTrimWhitespace;
      changed = true;
    }
    if (changed) {
      editor.updateOptions(patch);
      this.appliedOptions = {
        mode: request.mode,
        readOnly: request.readOnly,
        ignoreTrimWhitespace: request.ignoreTrimWhitespace,
      };
    }
    return modeChanged;
  }

  private wireSideEvents(
    monaco: typeof Monaco,
    sideEditor: Monaco.editor.IStandaloneCodeEditor,
    side: DiffSide,
  ): void {
    const collection = sideEditor.createDecorationsCollection?.([]);
    if (collection) {
      this.hoverDecorations.set(side, collection);
    }
    const markers = sideEditor.createDecorationsCollection?.([]);
    if (markers) {
      this.markerDecorations.set(side, markers);
    }

    if (typeof sideEditor.onMouseMove === "function") {
      this.listeners.push(
        sideEditor.onMouseMove((event) => {
          const line = event.target.position?.lineNumber;
          this.setHoverGlyph(side, line && line >= 1 ? line : undefined);
        }),
      );
    }
    if (typeof sideEditor.onMouseLeave === "function") {
      this.listeners.push(
        sideEditor.onMouseLeave(() => this.setHoverGlyph(side, undefined)),
      );
    }
    if (typeof sideEditor.onMouseDown === "function") {
      const glyphTarget = monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN;
      this.listeners.push(
        sideEditor.onMouseDown((event) => {
          const line = event.target.position?.lineNumber;
          if (event.target.type === glyphTarget && line && line >= 1) {
            this.lineClicked.emit({ side, line });
          }
        }),
      );
    }
    if (typeof sideEditor.onDidChangeCursorSelection === "function") {
      this.listeners.push(
        sideEditor.onDidChangeCursorSelection((event) =>
          this.handleSelectionChange(side, event.selection),
        ),
      );
    }
    if (typeof sideEditor.onKeyDown === "function") {
      this.listeners.push(
        sideEditor.onKeyDown((event) => {
          if (event.keyCode === monaco.KeyCode.Escape) {
            event.stopPropagation();
          }
        }),
      );
    }
  }

  private setHoverGlyph(side: DiffSide, line: number | undefined): void {
    const collection = this.hoverDecorations.get(side);
    if (!collection) {
      return;
    }
    if (line === undefined) {
      collection.clear();
      return;
    }
    collection.set([
      {
        range: {
          startLineNumber: line,
          startColumn: 1,
          endLineNumber: line,
          endColumn: 1,
        },
        options: {
          glyphMarginClassName: ADD_GLYPH_CLASS,
        },
      },
    ]);
  }

  private clearHoverGlyphs(): void {
    for (const collection of this.hoverDecorations.values()) {
      collection.clear();
    }
  }

  private handleSelectionChange(
    side: DiffSide,
    selection: Monaco.Selection,
  ): void {
    const isEmpty =
      selection.startLineNumber === selection.endLineNumber &&
      selection.startColumn === selection.endColumn;
    if (isEmpty) {
      this.lastSelectionKey = undefined;
      return;
    }
    const startLine = Math.min(
      selection.startLineNumber,
      selection.endLineNumber,
    );
    const endLine = Math.max(
      selection.startLineNumber,
      selection.endLineNumber,
    );
    const selectionKey = `${side}:${startLine}:${endLine}`;
    if (this.lastSelectionKey === selectionKey) {
      return;
    }
    this.lastSelectionKey = selectionKey;
    this.lineRangeSelected.emit({ side, startLine, endLine });
  }

  private disposeModels(
    pairs: readonly {
      original: Monaco.editor.ITextModel;
      modified: Monaco.editor.ITextModel;
    }[],
  ): void {
    for (const pair of pairs) {
      pair.original.dispose();
      pair.modified.dispose();
    }
  }

  private dispose(): void {
    this.destroyed = true;
    this.zoneManager?.dispose();
    this.zoneManager = undefined;
    this.clearHoverGlyphs();
    this.hoverDecorations.clear();
    for (const collection of this.markerDecorations.values()) {
      collection.clear();
    }
    this.markerDecorations.clear();
    for (const disposable of this.listeners.splice(0)) {
      disposable.dispose();
    }
    // The editor goes first: it still references the active models.
    this.editor?.dispose();
    this.editor = undefined;
    this.modelCache.disposeAll();
    this.activeKey = undefined;
    this.appliedOptions = undefined;
    this.lastSelectionKey = undefined;
  }
}
