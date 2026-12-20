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
import {
  DiffDecorationKind,
  DiffEditorDecorations,
} from "./diff-editor-decorations";
import type {
  DiffDecoration,
  DiffLineClick,
  DiffLineSelection,
} from "./diff-editor-decorations";
import {
  DiffModelCache,
  detectLanguageFromPath,
} from "./diff-editor-model-cache";
import { countLineChanges } from "./diff-editor-line-stats";
import type { LineStats } from "./diff-editor-line-stats";
import { diffEditorOptions, originalSideOptions } from "./diff-editor-options";
import { followTheme } from "./diff-editor-theme";
import { MonacoLoader } from "./monaco-loader";
import {
  DiffMode,
  DiffSide,
  DiffViewZoneManager,
} from "./diff-editor-view-zones";
import type { DiffViewZone, DiffZoneTemplate } from "./diff-editor-view-zones";

export { DiffDecorationKind, DiffMode, DiffSide };
export type {
  LineStats,
  DiffDecoration,
  DiffLineClick,
  DiffLineSelection,
  DiffViewZone,
  DiffZoneTemplate,
};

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

/** Host class while swapped models wait for their diff (they would show unaligned, uncoloured). */
const AWAITING_DIFF_CLASS = "diff-editor--awaiting-diff";
const SNAPSHOT_CLASS = "diff-editor-snapshot";

/** Safety net only: guards a stuck diff worker. The normal reveal waits for the painted diff. */
const REVEAL_FALLBACK_MS = 10_000;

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
  styleUrl: "./diff-editor.component.scss",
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
  private readonly sideDecorations = new DiffEditorDecorations({
    onLineClick: (event) => this.lineClicked.emit(event),
    onLineRangeSelect: (event) => this.lineRangeSelected.emit(event),
  });
  private readonly listeners: Monaco.IDisposable[] = [];
  private readonly monacoPromise: Promise<typeof Monaco>;

  private editor: Monaco.editor.IStandaloneDiffEditor | undefined;
  private zoneManager: DiffViewZoneManager | undefined;
  private activeKey: string | undefined;
  private appliedOptions: AppliedOptions | undefined;
  private destroyed = false;
  private revealTimer: ReturnType<typeof setTimeout> | undefined;
  private snapshot: HTMLElement | undefined;

  /** True when the Monaco import failed; the template shows an error instead of the editor. */
  protected readonly failed = signal(false);

  private readonly paintedState = signal(false);
  private readonly lineStatsState = signal<
    ({ key: string } & LineStats) | undefined
  >(undefined);
  /** Lines added and removed of the current model's diff; undefined until it is computed. */
  readonly lineStats = this.lineStatsState.asReadonly();

  /** False from a model swap until its computed diff is painted. */
  readonly painted = this.paintedState.asReadonly();

  constructor() {
    this.monacoPromise = inject(MonacoLoader)
      .load()
      .then((monaco) => {
        if (!this.destroyed) {
          followTheme(monaco, this.destroyRef);
        }
        return monaco;
      });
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
      this.sideDecorations.apply(this.decorations());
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

  /** Hides the host until the diff of the swapped models arrives; a timer guarantees it comes back. */
  private hideUntilDiff(): void {
    this.paintedState.set(false);
    this.host().nativeElement.classList.add(AWAITING_DIFF_CLASS);
    clearTimeout(this.revealTimer);
    this.revealTimer = setTimeout(() => this.reveal(), REVEAL_FALLBACK_MS);
  }

  /**
   * Covers the editor with a static copy of the diff on screen, so a file switch
   * goes straight from the old diff to the new one with no blank frames between.
   */
  private freezeFrame(): void {
    this.snapshot?.remove();
    const shown = this.host().nativeElement.firstElementChild;
    if (!(shown instanceof HTMLElement)) return;
    const copy = document.createElement("div");
    copy.className = SNAPSHOT_CLASS;
    copy.setAttribute("aria-hidden", "true");
    copy.appendChild(shown.cloneNode(true));
    this.host().nativeElement.after(copy);
    this.snapshot = copy;
  }

  /** Monaco paints the new diff on the next frame; reveal on the one after, so the raw models never show. */
  private revealAfterPaint(): void {
    requestAnimationFrame(() => requestAnimationFrame(() => this.reveal()));
  }

  private reveal(): void {
    clearTimeout(this.revealTimer);
    this.revealTimer = undefined;
    this.paintedState.set(true);
    this.host().nativeElement.classList.remove(AWAITING_DIFF_CLASS);
    this.snapshot?.remove();
    this.snapshot = undefined;
  }

  private async render(request: RenderRequest): Promise<void> {
    let monaco: typeof Monaco;
    try {
      monaco = await this.monacoPromise;
    } catch {
      if (!this.destroyed) {
        this.failed.set(true);
        this.paintedState.set(true);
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
    const editor = monaco.editor.createDiffEditor(
      this.host().nativeElement,
      diffEditorOptions({
        sideBySide: request.mode === DiffMode.Split,
        readOnly: request.readOnly,
        ignoreTrimWhitespace: request.ignoreTrimWhitespace,
      }),
    );
    editor.getOriginalEditor().updateOptions(originalSideOptions());
    editor.setModel({ original: entry.original, modified: entry.modified });
    // The first diff arrives a moment after the text: show both together.
    this.hideUntilDiff();
    this.editor = editor;
    this.activeKey = key;
    this.appliedOptions = {
      mode: request.mode,
      readOnly: request.readOnly,
      ignoreTrimWhitespace: request.ignoreTrimWhitespace,
    };
    this.disposeModels(evicted);

    this.zoneManager = new DiffViewZoneManager(editor, this.viewContainerRef);
    this.sideDecorations.attachSide(
      monaco,
      editor.getOriginalEditor(),
      DiffSide.Original,
    );
    this.sideDecorations.attachSide(
      monaco,
      editor.getModifiedEditor(),
      DiffSide.Modified,
    );
    if (typeof editor.onDidUpdateDiff === "function") {
      this.listeners.push(
        editor.onDidUpdateDiff(() => this.onDiffUpdated(editor)),
      );
    }
    this.zoneManager.sync(
      untracked(this.zones),
      request.mode,
      untracked(this.zoneTemplate),
    );
    this.sideDecorations.apply(untracked(this.decorations));
  }

  private onDiffUpdated(editor: Monaco.editor.IStandaloneDiffEditor): void {
    this.zoneManager?.syncZonePositions();
    // The event also fires when a swap clears the old diff; wait for the computed one.
    const changes = editor.getLineChanges();
    if (changes === null) return;
    this.lineStatsState.set({
      key: this.activeKey ?? "",
      ...countLineChanges(changes),
    });
    this.revealAfterPaint();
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
      this.freezeFrame();
      editor.setModel({ original: entry.original, modified: entry.modified });
      this.activeKey = key;
      this.lineStatsState.set(undefined);
      this.sideDecorations.resetSelection();
      this.sideDecorations.clearHover();
      this.hideUntilDiff();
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
      editor.getOriginalEditor().updateOptions(originalSideOptions());
      this.appliedOptions = {
        mode: request.mode,
        readOnly: request.readOnly,
        ignoreTrimWhitespace: request.ignoreTrimWhitespace,
      };
    }
    return modeChanged;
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
    clearTimeout(this.revealTimer);
    this.revealTimer = undefined;
    this.snapshot?.remove();
    this.snapshot = undefined;
    this.zoneManager?.dispose();
    this.zoneManager = undefined;
    this.sideDecorations.dispose();
    for (const disposable of this.listeners.splice(0)) {
      disposable.dispose();
    }
    // The editor goes first: it still references the active models.
    this.editor?.dispose();
    this.editor = undefined;
    this.modelCache.disposeAll();
    this.activeKey = undefined;
    this.appliedOptions = undefined;
  }
}
