import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
  untracked,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatInputModule } from "@angular/material/input";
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
import { DiffSkeletonComponent } from "../../../shared/ui/diff-skeleton/diff-skeleton.component";
import { delayedLoading } from "../../../shared/util/delayed-loading";
import { openExternalUrl } from "../../../shared/util/open-external-url";
import { inOverlay } from "../../../shared/util/overlay";
import { isViewed } from "../data/changed-files";
import type { FileChange } from "../data/changed-files";
import { FileContentKind } from "../data/file-content";
import {
  ContentStatus,
  EntryKind,
  LoadStatus,
  ReviewPageFacade,
} from "../data/review-page.facade";
import { ReviewPageContent } from "../data/review-page-content.facade";
import { ReviewPageThreads } from "../data/review-page-threads.facade";
import { PR_DRAFT_KEY } from "../data/review-page.model";
import { CommentComposerComponent } from "../ui/comment-composer.component";
import { FilesPaneComponent } from "../ui/files-pane.component";
import { FileHeaderBarComponent } from "../ui/file-header-bar.component";
import { FilePlaceholderComponent } from "../ui/file-placeholder.component";
import { PrHeaderComponent } from "../ui/pr-header.component";
import { PrOverviewComponent } from "../ui/pr-overview.component";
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
import { TokenLinkComponent } from "../../../shared/ui/token-link.component";

@Component({
  selector: "app-review-page",
  imports: [
    TokenLinkComponent,
    CommentComposerComponent,
    DiffEditorComponent,
    ErrorMessageComponent,
    FileHeaderBarComponent,
    FilesPaneComponent,
    FilePlaceholderComponent,
    DiffSkeletonComponent,
    MatButtonModule,
    MatInputModule,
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
  host: { "(document:keydown.escape)": "onEscape($event)" },
  templateUrl: "./review.page.html",
  styleUrl: "./review.page.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewPage {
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
  protected readonly loadingUi = delayedLoading(this.facade.loading);

  protected readonly filesWidth = signal(DEFAULT_FILES_WIDTH);
  protected readonly mode = signal(DiffMode.Split);
  protected readonly overviewComposerOpen = signal(false);
  private readonly editor = viewChild(DiffEditorComponent);
  /** The thread last jumped to with `]` / `[`, per file. */
  private threadCursor: { path: string; id: string } | undefined;
  protected readonly splitterLabel = $localize`:@@review.splitterLabel:Resize changed files pane`;
  protected readonly diff = computed(() => {
    const view = this.facade.fileView();
    return buildZones(
      this.facade.anchoredThreads(),
      view?.path ?? "",
      view?.original ?? "",
      view?.modified ?? "",
      this.threadActions.compose(),
    );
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
  protected readonly loadFailedText = $localize`:@@review.file.failed:The file could not be loaded.`;
  constructor() {
    registerReviewShell(this.facade, () => this.reload());
    // Warm Monaco so the first file does not wait for its import.
    inject(MonacoLoader)
      .load()
      .catch(() => undefined);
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

  protected selectOverview(): void {
    this.threadActions.closeCompose();
    void this.facade.select({ kind: EntryKind.Overview });
  }

  protected selectFile(path: string): void {
    this.threadActions.closeCompose();
    void this.facade.select({ kind: EntryKind.File, path });
  }

  protected retryFile(): void {
    const path = this.facade.selectedFile()?.path;
    if (path !== undefined) this.selectFile(path);
  }

  protected viewedChange(file: FileChange): void {
    void this.facade.toggleViewed(file.path);
  }

  protected step(delta: -1 | 1): void {
    this.threadActions.closeCompose();
    void this.facade.step(delta);
  }

  protected setMode(mode: DiffMode): void {
    this.mode.set(mode);
  }

  private toggleMode(): void {
    this.mode.update((m) =>
      m === DiffMode.Split ? DiffMode.Unified : DiffMode.Split,
    );
  }

  protected commentOnPr(): void {
    this.selectOverview();
    this.overviewComposerOpen.set(true);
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
        this.step(1);
        break;
      case ReviewShortcutAction.PrevFile:
        this.step(-1);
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
      case ReviewShortcutAction.OpenExternal:
        this.openExternal();
        break;
      case ReviewShortcutAction.BackOrCancel:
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

  private openExternal(): void {
    openExternalUrl(this.facade.pullRequest()?.url);
  }

  protected onEscape(event: Event): void {
    if (event.defaultPrevented || inOverlay(event.target)) {
      return;
    }
    event.preventDefault();
    void this.router.navigate(["/review"]);
  }
}

export default ReviewPage;
