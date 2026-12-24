import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PendingTasks,
  TemplateRef,
  ViewContainerRef,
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
import { ErrorMessageComponent } from "../../../shared/dsw/error-message/error-message.component";
import { OverlapDirective } from "../../../shared/dsw/layout/layout";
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
import type { SideViewport } from "./diff-editor-view-zone-viewport";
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
  readonly mode: DiffMode;
}

const MODEL_CACHE_SIZE = 12;

/** Host class while swapped models wait for their diff (they would show unaligned, uncoloured). */
const AWAITING_DIFF_CLASS = "awaiting-diff";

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
  imports: [ErrorMessageComponent],
  hostDirectives: [OverlapDirective],
  template: `
    @if (failed()) {
      <div class="diff-error">
        <dsw-error-message
          message="The diff editor could not be loaded."
          i18n-message="@@shared.diff-editor.loadFailed"
        />
      </div>
    } @else {
      <div class="diff-editor" #host></div>
      <div class="snapshot" #frozen aria-hidden="true"></div>
    }
  `,
  styleUrl: "./diff-editor.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Read by the view-zone content through styles/vendor/monaco.scss.
  host: {
    "[style.--app-diff-original-width.px]": "originalViewport()?.width",
    "[style.--app-diff-original-offset.px]":
      "originalViewport()?.scrollLeft || null",
    "[style.--app-diff-modified-width.px]": "modifiedViewport()?.width",
    "[style.--app-diff-modified-offset.px]":
      "modifiedViewport()?.scrollLeft || null",
  },
})
export class DiffEditorComponent {
  readonly original = input.required<string>();
  readonly modified = input.required<string>();
  readonly path = input("");
  readonly modelKey = input<string>();
  readonly mode = input<DiffMode>(DiffMode.Split);
  readonly zones = input<readonly DiffViewZone[]>([]);
  readonly decorations = input<readonly DiffDecoration[]>([]);

  readonly zoneTemplate = contentChild<DiffZoneTemplate>(TemplateRef);

  readonly lineClicked = output<DiffLineClick>();
  readonly lineRangeSelected = output<DiffLineSelection>();

  private readonly host = viewChild.required<ElementRef<HTMLElement>>("host");
  private readonly frozen = viewChild<ElementRef<HTMLElement>>("frozen");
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
  private appliedMode: DiffMode | undefined;
  private destroyed = false;
  private revealTimer: ReturnType<typeof setTimeout> | undefined;

  /** True when the Monaco import failed; the template shows an error instead of the editor. */
  protected readonly failed = signal(false);

  protected readonly originalViewport = signal<SideViewport | undefined>(
    undefined,
  );
  protected readonly modifiedViewport = signal<SideViewport | undefined>(
    undefined,
  );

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
        mode: this.mode(),
      };
      this.pendingTasks.run(() => this.render(request));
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
    const shown = this.host().nativeElement.firstElementChild;
    if (!(shown instanceof HTMLElement)) return;
    this.frozen()?.nativeElement.replaceChildren(shown.cloneNode(true));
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
    this.frozen()?.nativeElement.replaceChildren();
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
    const language = detectLanguageFromPath(monaco, request.path);

    if (!this.editor) {
      this.createEditor(monaco, key, language, request);
      return;
    }
    this.updateEditor(monaco, key, language, request);
  }

  private createEditor(
    monaco: typeof Monaco,
    key: string,
    language: string,
    request: RenderRequest,
  ): void {
    const { entry, evicted } = this.acquireModels(
      monaco,
      key,
      language,
      request,
    );
    const editor = monaco.editor.createDiffEditor(
      this.host().nativeElement,
      diffEditorOptions({ sideBySide: request.mode === DiffMode.Split }),
    );
    editor.getOriginalEditor().updateOptions(originalSideOptions());
    editor.setModel({ original: entry.original, modified: entry.modified });
    // The first diff arrives a moment after the text: show both together.
    this.hideUntilDiff();
    this.editor = editor;
    this.activeKey = key;
    this.appliedMode = request.mode;
    this.disposeModels(evicted);
    this.attachSideFeatures(monaco, editor, request.mode);
  }

  /** Zone manager, side decorations and the diff listener of a freshly created editor. */
  private attachSideFeatures(
    monaco: typeof Monaco,
    editor: Monaco.editor.IStandaloneDiffEditor,
    mode: DiffMode,
  ): void {
    this.zoneManager = new DiffViewZoneManager(
      editor,
      this.viewContainerRef,
      (side, viewport) =>
        (side === DiffSide.Original
          ? this.originalViewport
          : this.modifiedViewport
        ).set(viewport),
    );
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
      mode,
      untracked(this.zoneTemplate),
    );
    this.sideDecorations.apply(untracked(this.decorations));
  }

  private acquireModels(
    monaco: typeof Monaco,
    key: string,
    language: string,
    request: RenderRequest,
    activeKey?: string,
  ) {
    return this.modelCache.acquire(monaco, {
      key,
      original: request.original,
      modified: request.modified,
      language,
      maxEntries: MODEL_CACHE_SIZE,
      activeKey,
    });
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
    const { entry, evicted } = this.acquireModels(
      monaco,
      key,
      language,
      request,
      key,
    );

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
    if (this.appliedMode === request.mode) {
      return false;
    }
    editor.updateOptions({ renderSideBySide: request.mode === DiffMode.Split });
    editor.getOriginalEditor().updateOptions(originalSideOptions());
    this.appliedMode = request.mode;
    return true;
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
    this.appliedMode = undefined;
  }
}
