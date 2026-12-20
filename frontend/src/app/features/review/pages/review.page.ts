import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { TopBar } from "../../../core/shell/top-bar";
import {
  DiffEditorComponent,
  DiffMode,
} from "../../../shared/ui/diff-editor/diff-editor.component";
import type {
  DiffLineClick,
  DiffLineSelection,
} from "../../../shared/ui/diff-editor/diff-editor.component";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { IconComponent } from "../../../shared/ui/icon/icon.component";
import { SplitPaneComponent } from "../../../shared/ui/split-pane.component";
import { delayedLoading } from "../../../shared/util/delayed-loading";
import { openExternalUrl } from "../../../shared/util/open-external-url";
import { inOverlay } from "../../../shared/util/overlay";
import { isViewed } from "../data/changed-files";
import type { FileChange } from "../data/changed-files";
import { FileClass } from "../data/changed-files";
import { FileContentKind } from "../data/file-content";
import type { ReviewDecision } from "../data/review.facade";
import {
  ContentStatus,
  EntryKind,
  LoadStatus,
  ReviewPageFacade,
  ViewMode,
  WriteKind,
} from "../data/review-page.facade";
import { ReviewPageContent } from "../data/review-page-content.facade";
import { ReviewPageThreads } from "../data/review-page-threads.facade";
import {
  PR_DRAFT_KEY,
  fileDraftKey,
  replyDraftKey,
} from "../data/review-page.model";
import { AnchorSide } from "../data/thread-anchoring";
import { AnchorKind, Side } from "../data/threads";
import { ChangedFileRowComponent } from "../ui/changed-file-row.component";
import { CommentComposerComponent } from "../ui/comment-composer.component";
import { FileHeaderBarComponent } from "../ui/file-header-bar.component";
import { FilePlaceholderComponent } from "../ui/file-placeholder.component";
import { PrHeaderComponent } from "../ui/pr-header.component";
import { PrOverviewComponent } from "../ui/pr-overview.component";
import type {
  ThreadDraftEvent,
  ThreadReplyEvent,
  ThreadStatusEvent,
} from "../ui/pr-overview.component";
import { ReviewShortcutsDirective } from "../ui/review-shortcuts.directive";
import { ReviewShortcutAction } from "../ui/shortcut-keymap";
import { ThreadCardComponent } from "../ui/thread-card.component";
import {
  COMPOSE_ZONE_ID,
  anchorSideOf,
  buildZones,
  stepThread,
  threadOrder,
} from "./review-page.zones";
import type { ComposeAt } from "./review-page.zones";

const DEFAULT_FILES_WIDTH = 280;

/** Reviews one pull request (`/review/:repositoryId/:id`): files pane, PR header, Overview and the diff. */
@Component({
  selector: "app-review-page",
  imports: [
    ChangedFileRowComponent,
    CommentComposerComponent,
    DiffEditorComponent,
    ErrorMessageComponent,
    FileHeaderBarComponent,
    FilePlaceholderComponent,
    IconComponent,
    MatButtonModule,
    MatInputModule,
    PrHeaderComponent,
    PrOverviewComponent,
    ReviewShortcutsDirective,
    SplitPaneComponent,
    ThreadCardComponent,
  ],
  providers: [ReviewPageFacade, ReviewPageContent, ReviewPageThreads],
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
  private readonly topBar = inject(TopBar);
  private readonly switcher = inject(ConnectionSwitcher);
  private readonly hints = inject(ShortcutHints);
  private readonly footer = inject(FooterStatus);
  protected readonly facade = inject(ReviewPageFacade);

  protected readonly EntryKind = EntryKind;
  protected readonly ContentStatus = ContentStatus;
  protected readonly LoadStatus = LoadStatus;
  protected readonly FileClass = FileClass;
  protected readonly PR_DRAFT_KEY = PR_DRAFT_KEY;
  protected readonly COMPOSE_ZONE_ID = COMPOSE_ZONE_ID;
  protected readonly isViewed = isViewed;
  protected readonly loadingUi = delayedLoading(this.facade.loading);
  protected readonly fileLoadingUi = delayedLoading(
    computed(() => this.facade.fileView()?.status === ContentStatus.Loading),
  );

  protected readonly filesWidth = signal(DEFAULT_FILES_WIDTH);
  protected readonly filesCollapsed = signal(false);
  protected readonly overviewComposerOpen = signal(false);
  protected readonly compose = signal<ComposeAt | undefined>(undefined);
  private readonly editor = viewChild(DiffEditorComponent);
  /** The thread last jumped to with `]` / `[`, per file. */
  private threadCursor: { path: string; id: string } | undefined;
  protected readonly splitterLabel = $localize`:@@review.page.splitterLabel:Resize changed files pane`;
  protected readonly toggleFilesLabel = computed(() =>
    this.filesCollapsed()
      ? $localize`:@@review.page.files.show:Show changed files`
      : $localize`:@@review.page.files.hide:Hide changed files`,
  );
  protected readonly editorMode = computed(() =>
    this.facade.mode() === ViewMode.Split ? DiffMode.Split : DiffMode.Unified,
  );
  protected readonly replyDrafts = computed(() =>
    Object.fromEntries(
      this.facade
        .threads()
        .map((t) => [t.id, this.facade.draft(replyDraftKey(t.id))]),
    ),
  );
  protected readonly threadsById = computed(
    () => new Map(this.facade.threads().map((t) => [t.id, t])),
  );
  protected readonly diff = computed(() => {
    const view = this.facade.fileView();
    return buildZones(
      this.facade.anchoredThreads(),
      view?.path ?? "",
      view?.original ?? "",
      view?.modified ?? "",
      this.compose(),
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
  protected readonly loadFailedText = $localize`:@@review.page.file.failed:The file could not be loaded.`;
  protected readonly composeDraftKey = computed(() => {
    const at = this.compose();
    const path = this.facade.selectedFile()?.path;
    return at === undefined || path === undefined
      ? ""
      : fileDraftKey(path, at.side, at.startLine);
  });

  constructor() {
    this.topBar.setBack({
      label: $localize`:@@review.page.back:Back to Inbox`,
      shortcut: "Esc",
      route: "/review",
    });
    this.hints.setHints(
      $localize`:@@review.page.hints:j/k File · n/p Change · ]/[ Thread · c Comment · u Unified/Split · o Open in browser · r Refresh · Esc Back`,
    );
    this.footer.setSource(undefined);
    effect(() => {
      this.topBar.setConnection(this.switcher.activeName() || undefined);
    });
    effect(() => {
      const repositoryId = this.repositoryId();
      const id = Number(this.id());
      untracked(() => {
        this.facade.load(repositoryId, id);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.topBar.setBack(undefined);
      this.topBar.setConnection(undefined);
      this.hints.setHints(undefined);
      this.footer.setSource(undefined);
    });
  }

  protected toggleFiles(): void {
    this.filesCollapsed.update((collapsed) => !collapsed);
  }

  protected onFilesWidthChange(width: number): void {
    this.filesWidth.set(width);
  }

  protected onFilter(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.facade.setFilter(event.target.value);
    }
  }

  protected reload(): void {
    this.facade.load(this.repositoryId(), Number(this.id()));
  }

  protected selectOverview(): void {
    this.compose.set(undefined);
    void this.facade.select({ kind: EntryKind.Overview });
  }

  protected selectFile(path: string): void {
    this.compose.set(undefined);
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
    this.compose.set(undefined);
    void this.facade.step(delta);
  }

  protected setMode(mode: DiffMode): void {
    this.facade.setMode(
      mode === DiffMode.Split ? ViewMode.Split : ViewMode.Unified,
    );
  }

  protected decide(decision: ReviewDecision): void {
    void this.facade.setDecision(decision);
  }

  protected retryDecision(): void {
    void this.facade.retryFor(WriteKind.Decision, "");
  }

  protected decisionError(): string | undefined {
    return this.facade.failureText(WriteKind.Decision, "");
  }

  protected decisionTokenUrl(): string | undefined {
    return this.facade.failureTokenUrl(WriteKind.Decision, "");
  }

  protected commentOnPr(): void {
    this.selectOverview();
    this.overviewComposerOpen.set(true);
  }

  // ---- Overview (PR-level threads) ------------------------------------------

  protected newPrThread(body: string): void {
    void this.facade.createThread({
      anchor: { kind: AnchorKind.PULL_REQUEST },
      draftKey: PR_DRAFT_KEY,
      body,
    });
  }

  protected prThreadError(): string | undefined {
    return this.facade.failureText(WriteKind.NewThread, "");
  }

  protected prThreadTokenUrl(): string | undefined {
    return this.facade.failureTokenUrl(WriteKind.NewThread, "");
  }

  protected inlineTokenUrl(): string | undefined {
    const path = this.facade.selectedFile()?.path;
    return path === undefined
      ? undefined
      : this.facade.failureTokenUrl(WriteKind.NewThread, path);
  }

  protected retryNewPrThread(): void {
    void this.facade.retryFor(WriteKind.NewThread, "");
  }

  protected replyTo(event: ThreadReplyEvent): void {
    void this.facade.reply(
      event.threadId,
      replyDraftKey(event.threadId),
      event.body,
    );
  }

  protected replyDraft(event: ThreadDraftEvent): void {
    void this.facade.saveDraft(replyDraftKey(event.threadId), event.body);
  }

  protected setStatus(event: ThreadStatusEvent): void {
    void this.facade.setThreadStatus(event.threadId, event.status);
  }

  protected retryThread(threadId: string): void {
    void this.facade.retryFor(WriteKind.Reply, threadId).then((sent) => {
      if (!sent) void this.facade.retryFor(WriteKind.Status, threadId);
    });
  }

  // ---- inline threads and the composer ------------------------------------

  protected openCompose(
    side: AnchorSide,
    startLine: number,
    endLine: number,
  ): void {
    this.compose.set({ side, startLine, endLine });
  }

  protected onLineClicked(click: DiffLineClick): void {
    this.openCompose(anchorSideOf(click.side), click.line, click.line);
  }

  protected onRangeSelected(range: DiffLineSelection): void {
    this.openCompose(anchorSideOf(range.side), range.startLine, range.endLine);
  }

  protected closeCompose(): void {
    this.compose.set(undefined);
  }

  protected async sendInline(body: string): Promise<void> {
    const at = this.compose();
    const path = this.facade.selectedFile()?.path;
    if (at === undefined || path === undefined) return;
    this.compose.set(undefined);
    const sent = await this.facade.createThread({
      anchor: {
        kind: AnchorKind.LINE,
        path,
        side: at.side === AnchorSide.Left ? Side.LEFT : Side.RIGHT,
        startLine: at.startLine,
        endLine: at.endLine,
      },
      draftKey: fileDraftKey(path, at.side, at.startLine),
      body,
    });
    if (!sent) this.compose.set(at);
  }

  protected inlineError(): string | undefined {
    const path = this.facade.selectedFile()?.path;
    return path === undefined
      ? undefined
      : this.facade.failureText(WriteKind.NewThread, path);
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
        this.facade.toggleMode();
        break;
      case ReviewShortcutAction.Refresh:
        this.reload();
        break;
      case ReviewShortcutAction.Comment:
        this.commentOnPr();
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
