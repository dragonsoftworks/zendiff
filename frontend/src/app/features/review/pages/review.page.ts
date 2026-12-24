import type { AnchoredThread } from "../data/review-ui.facade";
import type { FileView } from "../data/review-ui.facade";
import type { ComposeAt, DiffZones } from "./review-page.zones";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ErrorHandler,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
  untracked,
} from "@angular/core";
import { Router } from "@angular/router";
import {
  DiffEditorComponent,
  DiffMode,
} from "../../../shared/ui/diff-editor/diff-editor.component";
import { MonacoLoader } from "../../../shared/ui/diff-editor/monaco-loader";
import type {
  DiffLineClick,
  DiffLineSelection,
} from "../../../shared/ui/diff-editor/diff-editor.component";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { SplitPaneComponent } from "../../../shared/ui/split-pane.component";
import { CardDirective } from "../../../shared/dsw/card/card";
import { DocumentSkeletonComponent } from "../../../shared/dsw/document-skeleton/document-skeleton.component";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
import { ButtonDirective } from "../../../shared/dsw/button/button";
import { DiffSkeletonComponent } from "../../../shared/ui/diff-skeleton/diff-skeleton.component";
import { TokenLinkComponent } from "../../../shared/ui/token-link.component";
import { errorText } from "../../../shared/util/error-text";
import {
  ChangeKind,
  FileContentKind,
  isViewed,
} from "../data/review-ui.facade";
import type { FileChange } from "../data/review-ui.facade";
import { LoadStatus, ReviewPageFacade } from "../data/review-page.facade";
import { ReviewPageContent } from "../data/review-page-content.facade";
import { ReviewPageThreads } from "../data/review-page-threads.facade";
import {
  ContentStatus,
  EntryKind,
  PR_DRAFT_KEY,
} from "../data/review-ui.facade";
import { CommentComposerComponent } from "../ui/comment-composer.component";
import { FilesPaneComponent } from "../ui/files-pane.component";
import { FileHeaderBarComponent } from "../ui/file-header-bar.component";
import { FilePlaceholderComponent } from "../ui/file-placeholder.component";
import { PrHeaderComponent } from "../ui/pr-header.component";
import { PrOverviewComponent } from "../ui/pr-overview.component";
import type { FileThreadOpenEvent } from "../ui/pr-overview.component";
import { ReviewShortcutsDirective } from "../ui/review-shortcuts.directive";
import { ReviewShortcutAction } from "../ui/shortcut-keymap";
import { ThreadCardComponent } from "../ui/thread-card.component";
import {
  COMPOSE_ZONE_ID,
  sideOfDiff,
  buildZones,
  stepThread,
  threadOrder,
} from "./review-page.zones";
import { registerReviewShell } from "./review-page.shell";
import { ReviewThreadActions } from "./review-page.thread-actions";

const DEFAULT_FILES_WIDTH = 280;

/** Reviews one pull request (`/review/:repositoryId/:id`): files pane, PR header, Overview and the diff. */
@Component({
  selector: "app-review-page",
  imports: [
    ...DSW_LAYOUT,
    CardDirective,
    DocumentSkeletonComponent,
    TokenLinkComponent,
    CommentComposerComponent,
    DiffEditorComponent,
    ErrorMessageComponent,
    FileHeaderBarComponent,
    FilesPaneComponent,
    FilePlaceholderComponent,
    DiffSkeletonComponent,
    ButtonDirective,
    PrHeaderComponent,
    PrOverviewComponent,
    ReviewShortcutsDirective,
    SplitPaneComponent,
    ThreadCardComponent,
  ],
  providers: [
    ReviewPageFacade,
    ReviewPageContent,
    ReviewPageThreads,
    ReviewThreadActions,
  ],
  templateUrl: "./review.page.html",
  styleUrl: "./review.page.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewPage {
  private readonly errors = inject(ErrorHandler);
  /** Route param `:repositoryId`. */
  readonly repositoryId = input.required<string>();
  /** Route param `:id`. */
  readonly id = input.required<string>();

  private readonly router = inject(Router);
  protected readonly facade = inject(ReviewPageFacade);
  protected readonly threadActions = inject(ReviewThreadActions);

  protected readonly EntryKind = EntryKind;
  protected readonly ContentStatus = ContentStatus;
  protected readonly DiffMode = DiffMode;
  protected readonly LoadStatus = LoadStatus;
  protected readonly PR_DRAFT_KEY = PR_DRAFT_KEY;
  protected readonly COMPOSE_ZONE_ID = COMPOSE_ZONE_ID;
  protected readonly isViewed = isViewed;
  /** True until the pull request has arrived (and while it has not failed). */
  protected readonly loadingSkeleton = computed(
    () =>
      this.facade.pullRequest() === undefined &&
      this.facade.status() !== LoadStatus.Failed,
  );

  protected readonly filesWidth = signal(DEFAULT_FILES_WIDTH);
  protected readonly mode = signal(DiffMode.Split);
  protected readonly overviewComposerOpen = signal(false);
  /** The Overview thread row waiting for its file to paint, to scroll the thread into view. */
  private readonly pendingReveal = signal<FileThreadOpenEvent | undefined>(
    undefined,
  );
  private readonly editor = viewChild(DiffEditorComponent);
  /** The last text diff shown: the editor stays mounted (hidden) on Overview and placeholders. */
  protected readonly editorView = linkedSignal<
    FileView | undefined,
    FileView | undefined
  >({
    source: this.facade.fileView,
    computation: (view, previous) =>
      view?.status === ContentStatus.Ready ? view : previous?.value,
  });
  /** The editor is visible: a text file is selected and its diff is painted. */
  protected readonly editorShown = computed(
    () =>
      this.textFileSelected() &&
      !this.facade.fileSkeleton() &&
      (this.editor()?.painted() ?? false),
  );
  /** The skeleton covers the diff while the file loads or its diff is not yet painted. */
  protected readonly skeletonShown = computed(
    () =>
      this.facade.fileSkeleton() ||
      (this.textFileSelected() && !(this.editor()?.painted() ?? false)),
  );
  /** Lines added/removed of the open text file; none for placeholders or before its diff is computed. */
  protected readonly fileStats = computed(() => {
    const counts = this.editor()?.lineStats();
    const view = this.facade.fileView();
    if (!this.textFileSelected() || counts === undefined) return undefined;
    if (counts.key !== view?.key) return undefined;
    // The empty side of an added or deleted file reads as one blank line.
    const kind = this.facade.selectedFile()?.kind;
    if (kind === ChangeKind.ADD) return { ...counts, removed: 0 };
    if (kind === ChangeKind.DELETE) return { ...counts, added: 0 };
    return counts;
  });
  protected readonly prDraft = computed(() => this.facade.draft(PR_DRAFT_KEY));
  protected readonly composeDraft = computed(() =>
    this.facade.draft(this.threadActions.composeDraftKey()),
  );
  protected readonly selectedFileViewed = computed(() => {
    const file = this.facade.selectedFile();
    return file === undefined ? false : isViewed(file, this.facade.viewed());
  });
  protected readonly outdatedMap = computed<Readonly<Record<string, boolean>>>(
    () => {
      const map: Record<string, boolean> = {};
      for (const id of this.diff().outdated) {
        map[id] = true;
      }
      return map;
    },
  );
  protected readonly selectedFailureText = computed(() => {
    const view = this.facade.fileView();
    return view !== undefined && view.status === ContentStatus.Failed
      ? this.failureText(view)
      : "";
  });
  protected readonly textFileSelected = computed(
    () =>
      this.facade.selected().kind !== EntryKind.Overview &&
      this.facade.selectedFile() !== undefined &&
      this.facade.fileView()?.status === ContentStatus.Ready,
  );
  private readonly filesPane = viewChild(FilesPaneComponent);
  private initialFocusDone = false;
  /** The thread last jumped to with `]` / `[`, per file. */
  private threadCursor: { path: string; id: string } | undefined;
  protected readonly splitterLabel = $localize`:@@review.splitterLabel:Resize changed files pane`;
  /**
   * Zones of the shown text diff. On Overview or a placeholder they keep their
   * last value, so the hidden editor comes back with its gaps already in place.
   */
  protected readonly diff = linkedSignal<
    {
      view: FileView | undefined;
      shown: boolean;
      threads: readonly AnchoredThread[];
      compose: ComposeAt | undefined;
    },
    DiffZones
  >({
    source: () => {
      const view = this.facade.fileView();
      return {
        view,
        shown:
          view?.status === ContentStatus.Ready &&
          this.facade.selectedFile()?.path === view.path,
        threads: this.facade.anchoredThreads(),
        compose: this.threadActions.compose(),
      };
    },
    computation: ({ view, shown, threads, compose }, previous) =>
      shown || previous === undefined
        ? buildZones(
            threads,
            view?.path ?? "",
            view?.original ?? "",
            view?.modified ?? "",
            compose,
          )
        : previous.value,
  });
  /** The content the placeholder describes (binary or too large). */
  protected readonly placeholderContent = computed(() => {
    const view = this.facade.fileView();
    if (view === undefined) return undefined;
    return {
      kind:
        view.status === ContentStatus.Binary
          ? FileContentKind.BINARY
          : FileContentKind.TOO_LARGE,
      sizeBytes: view.sizeBytes,
      lineCount: view.lineCount,
    };
  });
  protected failureText(view: FileView): string {
    const e = view.error;
    return e === undefined
      ? this.loadFailedText
      : errorText(e.code, e.message, e.requiredScopes);
  }

  protected readonly loadFailedText = $localize`:@@review.file.failed:The file could not be loaded.`;
  constructor() {
    registerReviewShell(this.facade, () => this.reload());
    // Warm Monaco so the first file does not wait for its import. A failed warm-up is logged;
    // the diff editor loads Monaco itself and shows that failure to the user.
    inject(MonacoLoader)
      .load()
      .catch((e: unknown) =>
        console.warn("Monaco warm-up failed; the diff editor will retry", e),
      );
    effect(() => {
      const pane = this.filesPane();
      if (
        pane !== undefined &&
        this.facade.pullRequest() !== undefined &&
        !this.initialFocusDone
      ) {
        this.initialFocusDone = true;
        untracked(() => pane.focusSelected());
      }
    });
    effect(() => {
      const target = this.pendingReveal();
      if (target === undefined) return;
      const view = this.facade.fileView();
      if (
        this.facade.selectedFile()?.path !== target.path ||
        view?.status !== ContentStatus.Ready ||
        view.path !== target.path ||
        !this.editorShown()
      ) {
        return;
      }
      const placed = this.diff().zones.some((z) => z.id === target.threadId);
      untracked(() => {
        if (!placed || this.editor()?.revealZone(target.threadId) === true) {
          this.pendingReveal.set(undefined);
        }
      });
    });
    effect(() => {
      const repositoryId = this.repositoryId();
      const id = Number(this.id());
      untracked(() => {
        this.facade.load(repositoryId, id);
      });
    });
  }

  protected onFilesWidthChange(width: number): void {
    this.filesWidth.set(width);
  }

  protected reload(): void {
    this.facade.load(this.repositoryId(), Number(this.id()));
  }

  /** Opens the file of an Overview thread row; the thread is revealed once the diff is painted. */
  protected openFileThread(target: FileThreadOpenEvent): void {
    this.threadActions.closeCompose();
    this.pendingReveal.set(target);
    this.run(this.facade.select({ kind: EntryKind.File, path: target.path }));
  }

  protected selectOverview(): void {
    this.pendingReveal.set(undefined);
    this.threadActions.closeCompose();
    this.run(this.facade.select({ kind: EntryKind.Overview }));
  }

  protected selectFile(path: string): void {
    this.pendingReveal.set(undefined);
    this.threadActions.closeCompose();
    this.run(this.facade.select({ kind: EntryKind.File, path }));
  }

  protected retryFile(): void {
    const path = this.facade.selectedFile()?.path;
    if (path !== undefined) this.selectFile(path);
  }

  /** Reports the failure of a started action to the app's error handler. */
  private run(action: Promise<unknown>): void {
    action.catch((error: unknown) => {
      this.errors.handleError(error);
    });
  }

  protected viewedChange(file: FileChange): void {
    this.run(this.facade.toggleViewed(file.path));
  }

  protected step(delta: -1 | 1): void {
    this.threadActions.closeCompose();
    this.run(this.facade.step(delta));
  }

  /** Walks filter → Overview → files; focus always returns to the files pane. */
  private async walk(delta: -1 | 1): Promise<void> {
    const pane = this.filesPane();
    this.threadActions.closeCompose();
    this.overviewComposerOpen.set(false);
    if (pane?.filterFocused() === true) {
      if (delta > 0) {
        await this.enterList();
        pane.focusSelected();
      }
      return;
    }
    if (!(await this.facade.walk(delta))) {
      pane?.focusFilter();
      return;
    }
    pane?.focusSelected();
  }

  /** From the filter: opens Overview, or the first file when there is no Overview. */
  private async enterList(): Promise<void> {
    if (this.facade.overviewAvailable()) {
      await this.facade.select({ kind: EntryKind.Overview });
      return;
    }
    const first = this.facade.groups()[0]?.files[0];
    if (first !== undefined) {
      await this.facade.select({ kind: EntryKind.File, path: first.path });
    }
  }

  protected setMode(mode: DiffMode): void {
    this.mode.set(mode);
  }

  private toggleMode(): void {
    this.mode.update((m) =>
      m === DiffMode.Split ? DiffMode.Unified : DiffMode.Split,
    );
  }

  protected onLineClicked(click: DiffLineClick): void {
    this.threadActions.openCompose(
      sideOfDiff(click.side),
      click.line,
      click.line,
    );
  }

  protected onRangeSelected(range: DiffLineSelection): void {
    this.threadActions.openCompose(
      sideOfDiff(range.side),
      range.startLine,
      range.endLine,
    );
  }

  protected onShortcut(action: ReviewShortcutAction): void {
    switch (action) {
      case ReviewShortcutAction.NextFile:
        this.run(this.walk(1));
        break;
      case ReviewShortcutAction.PrevFile:
        this.run(this.walk(-1));
        break;
      case ReviewShortcutAction.ToggleDiffMode:
        this.toggleMode();
        break;
      case ReviewShortcutAction.Refresh:
        this.reload();
        break;
      case ReviewShortcutAction.NextChange:
        this.editor()?.nextChange();
        break;
      case ReviewShortcutAction.PrevChange:
        this.editor()?.previousChange();
        break;
      case ReviewShortcutAction.NextThread:
        this.jumpToThread(1);
        break;
      case ReviewShortcutAction.PrevThread:
        this.jumpToThread(-1);
        break;
      case ReviewShortcutAction.Filter:
        this.filesPane()?.focusFilter();
        break;
      case ReviewShortcutAction.ToggleViewed:
        this.toggleSelectedViewed();
        break;
      case ReviewShortcutAction.BackOrCancel:
        this.run(this.router.navigate(["/inbox"]));
        break;
      case ReviewShortcutAction.ExpandThread:
      case ReviewShortcutAction.Sheet:
        break;
      default: {
        const exhaustive: never = action;
        return exhaustive;
      }
    }
  }

  private jumpToThread(delta: -1 | 1): void {
    const path = this.facade.selectedFile()?.path;
    const editor = this.editor();
    if (path === undefined || editor === undefined) return;
    const cursor = this.threadCursor;
    const current = cursor?.path === path ? cursor.id : undefined;
    const id = stepThread(threadOrder(this.diff().zones), current, delta);
    if (id !== undefined && editor.revealZone(id)) {
      this.threadCursor = { path, id };
    }
  }

  private toggleSelectedViewed(): void {
    const path = this.facade.selectedFile()?.path;
    if (path !== undefined) this.run(this.facade.toggleViewed(path));
  }
}

export default ReviewPage;
