import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
} from "@angular/core";
import { ButtonDirective } from "../../../shared/dsw/button/button";
import { CardDirective } from "../../../shared/dsw/card/card";
import { ErrorMessageComponent } from "../../../shared/dsw/error-message/error-message.component";
import { EyebrowDirective } from "../../../shared/dsw/eyebrow/eyebrow";
import { DSW_ICON } from "../../../shared/dsw/icon/icon.component";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
import { DSW_LIST } from "../../../shared/dsw/list/list.component";
import { TruncateDirective } from "../../../shared/dsw/truncate/truncate";
import { adoMentionExtension } from "./ado-mention";
import { MarkdownComponent } from "../../../shared/ui/markdown/markdown.component";
import {
  AnchorKind,
  ThreadScope,
  ThreadStatus,
  filterByScope,
  orderComments,
  scopeCounts,
  sortThreads,
} from "../data/review-ui.facade";
import type { CommentThreadView } from "../data/review-ui.facade";
import { CommentComposerComponent } from "./comment-composer.component";
import { ThreadCardComponent } from "./thread-card.component";
import { ThreadScopeFilterComponent } from "./thread-scope-filter.component";

const DEFAULT_STATUS_OPTIONS: readonly ThreadStatus[] = [
  ThreadStatus.OPEN,
  ThreadStatus.RESOLVED,
  ThreadStatus.WONT_FIX,
];

export interface ThreadReplyEvent {
  readonly threadId: string;
  readonly body: string;
}

export interface ThreadDraftEvent {
  readonly threadId: string;
  readonly body: string;
}

export interface ThreadStatusEvent {
  readonly threadId: string;
  readonly status: ThreadStatus;
}

export interface FileThreadOpenEvent {
  readonly path: string;
  readonly threadId: string;
}

interface FileThreadRow {
  readonly id: string;
  readonly path: string;
  readonly name: string;
  readonly folder: string;
  readonly line: number | undefined;
  readonly author: string;
  readonly excerpt: string;
  readonly status: string;
  readonly replies: number;
  readonly available: boolean;
}

function statusText(status: ThreadStatus): string {
  switch (status) {
    case ThreadStatus.OPEN:
      return $localize`:@@review.threads.status.open:Open`;
    case ThreadStatus.RESOLVED:
      return $localize`:@@review.threads.status.resolved:Resolved`;
    case ThreadStatus.WONT_FIX:
      return $localize`:@@review.threads.status.wontFix:Won't fix`;
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

function rowOf(
  thread: CommentThreadView,
  available: ReadonlySet<string>,
): FileThreadRow {
  const path = thread.anchor.path ?? "";
  const slash = path.lastIndexOf("/");
  const first = orderComments(thread.comments)[0]?.comment;
  const body = first?.body.trim() ?? "";
  return {
    id: thread.id,
    path,
    name: path.slice(slash + 1),
    folder: slash < 0 ? "" : path.slice(0, slash + 1),
    line:
      thread.anchor.kind === AnchorKind.LINE
        ? thread.anchor.startLine
        : undefined,
    author: first?.author.displayName ?? "",
    excerpt: body.split("\n")[0] ?? "",
    status: statusText(thread.status),
    replies: Math.max(0, thread.comments.length - 1),
    available: available.has(path),
  };
}

/**
 * Presentational content for the Review "Overview" entry:
 * renders the PR description as sanitized markdown with mentions, PR-level comment threads
 * with Active/Resolved/All scope filtering, and a composer for new PR-level threads.
 */
import { TokenLinkComponent } from "../../../shared/ui/token-link.component";

@Component({
  selector: "app-pr-overview",
  imports: [
    NgTemplateOutlet,
    TokenLinkComponent,
    CommentComposerComponent,
    CardDirective,
    ErrorMessageComponent,
    EyebrowDirective,
    TruncateDirective,
    ...DSW_ICON,
    ...DSW_LAYOUT,
    ...DSW_LIST,
    MarkdownComponent,
    ButtonDirective,
    ThreadCardComponent,
    ThreadScopeFilterComponent,
  ],
  template: `
    <div class="overview" dswStack gap="section">
      <section class="description-section" dswStack gap="card">
        <h2
          class="section-title"
          dswEyebrow
          i18n="@@review.overview.description"
        >
          Description
        </h2>
        <div dswCard fill="filled">
          @if (hasDescription()) {
            <app-markdown
              [source]="description()"
              [extensions]="markdownExtensions()"
            />
          } @else {
            <p class="empty-note" i18n="@@review.overview.noDescription">
              No description provided.
            </p>
          }
        </div>
      </section>

      <section class="threads-section" dswStack gap="card">
        <div dswCluster gap="card">
          <h2 class="section-title" dswEyebrow i18n="@@review.overview.threads">
            Comments
          </h2>
          <app-thread-scope-filter
            [scope]="scope()"
            [counts]="counts()"
            (scopeChange)="scope.set($event)"
          />
          <span dswClusterFill></span>
          @if (canComment() && !composerOpen()) {
            <button
              dswButton="secondary"
              tone="accent"
              type="button"
              class="new-thread-btn"
              (click)="composerOpen.set(true)"
            >
              <svg appIcon name="message-square"></svg>
              <span i18n="@@review.overview.newComment">New comment</span>
            </button>
          }
        </div>

        @if (canComment() && composerOpen()) {
          <div
            class="new-thread-composer"
            dswCard
            dswStack
            fill="filled"
            gap="label"
          >
            <app-comment-composer
              [draft]="newThreadDraft()"
              [offline]="offline()"
              [sending]="newThreadSending()"
              [autoFocus]="true"
              (draftChange)="newThreadDraftChange.emit($event)"
              (submitted)="newThread.emit($event)"
              (cancelled)="composerOpen.set(false)"
            />
            <dsw-error-message inline [message]="newThreadError()">
              @if (newThreadTokenUrl(); as url) {
                <app-token-link dswErrorActions [url]="url" />
              }
              <button
                dswErrorActions
                dswButton="secondary"
                tone="accent"
                type="button"
                class="retry-btn"
                (click)="newThreadRetry.emit()"
                i18n="@@review.overview.retry"
              >
                Retry
              </button>
            </dsw-error-message>
          </div>
        }

        <div dswStack gap="card">
          @for (view of threadViews(); track view.thread.id) {
            <app-thread-card
              [thread]="view.thread"
              [canReply]="canReply()"
              [canSetStatus]="canSetStatus()"
              [statusOptions]="statusOptions()"
              [mentions]="mentions()"
              [offline]="offline()"
              [replyDraft]="view.draft"
              (reply)="reply.emit({ threadId: view.thread.id, body: $event })"
              (replyDraftChange)="
                replyDraftChange.emit({
                  threadId: view.thread.id,
                  body: $event,
                })
              "
              (statusChange)="
                statusChange.emit({
                  threadId: view.thread.id,
                  status: $event,
                })
              "
              (retry)="retry.emit(view.thread.id)"
            />
          } @empty {
            @if (fileRows().length === 0) {
              <p class="empty-note">{{ emptyThreadsText() }}</p>
            }
          }
        </div>
      </section>

      @if (fileThreadsSorted().length > 0 && fileRows().length > 0) {
        <section class="file-threads-section" dswStack gap="card">
          <h2
            id="file-threads-title"
            class="section-title"
            dswEyebrow
            i18n="@@review.overview.fileThreads"
          >
            Comments on files
          </h2>
          <dsw-list size="lg" aria-labelledby="file-threads-title">
            @for (row of fileRows(); track row.id) {
              @if (row.available) {
                <button
                  dswListItem
                  type="button"
                  class="file-thread-row"
                  (click)="openFileThread(row)"
                >
                  <span dswListTitle dswCluster nowrap gap="none">
                    <ng-container
                      *ngTemplateOutlet="rowTitle; context: { $implicit: row }"
                    />
                  </span>
                  <span dswListMeta>{{ row.author }} · {{ row.excerpt }}</span>
                  <span dswListTrailing>
                    <ng-container
                      *ngTemplateOutlet="rowState; context: { $implicit: row }"
                    />
                  </span>
                </button>
              } @else {
                <div dswListItem class="file-thread-row">
                  <span dswListTitle dswCluster nowrap gap="none">
                    <ng-container
                      *ngTemplateOutlet="rowTitle; context: { $implicit: row }"
                    />
                  </span>
                  <span dswListMeta>{{ row.author }} · {{ row.excerpt }}</span>
                  <span dswListTrailing>
                    <ng-container
                      *ngTemplateOutlet="rowState; context: { $implicit: row }"
                    />
                    <span i18n="@@review.overview.fileGone"
                      >file not in this version</span
                    >
                  </span>
                </div>
              }
            }
          </dsw-list>
        </section>
      }

      <ng-template #rowTitle let-row>
        <span class="folder" dswTruncate>{{ row.folder }}</span><span
          class="file-name"
          >{{ row.name }}</span
        >
        @if (row.line !== undefined) {
          <span class="file-name">:{{ row.line }}</span>
        }
      </ng-template>
      <ng-template #rowState let-row>
        <span>{{ row.status }}</span>
        @if (row.replies > 0) {
          <span i18n="@@review.overview.replies">{row.replies, plural,
            =1 {1 reply}
            other {{{ row.replies }} replies}
          }</span>
        }
      </ng-template>
    </div>
  `,
  styleUrl: "./pr-overview.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrOverviewComponent {
  readonly description = input("");
  readonly threads = input<readonly CommentThreadView[]>([]);
  readonly mentions = input<Readonly<Record<string, string>>>();
  protected readonly markdownExtensions = computed(() => [
    adoMentionExtension(this.mentions()),
  ]);
  readonly canComment = input(false);
  readonly canReply = input(false);
  readonly canSetStatus = input(false);
  readonly statusOptions = input<readonly ThreadStatus[]>(
    DEFAULT_STATUS_OPTIONS,
  );
  readonly offline = input(false);
  readonly newThreadDraft = input("");
  readonly newThreadSending = input(false);
  readonly newThreadError = input<string | undefined>(undefined);
  readonly newThreadTokenUrl = input<string | undefined>(undefined);
  readonly replyDrafts = input<Readonly<Record<string, string>>>({});

  /** File-level and line threads of the whole pull request. */
  readonly fileThreads = input<readonly CommentThreadView[]>([]);
  /** Paths of the latest iteration in files-pane order; threads on other paths are not clickable. */
  readonly filePaths = input<readonly string[]>([]);

  readonly scope = model<ThreadScope>(ThreadScope.Active);
  readonly composerOpen = model(false);

  readonly newThread = output<string>();
  readonly newThreadDraftChange = output<string>();
  readonly newThreadRetry = output();
  readonly reply = output<ThreadReplyEvent>();
  readonly replyDraftChange = output<ThreadDraftEvent>();
  readonly statusChange = output<ThreadStatusEvent>();
  readonly retry = output<string>();
  /** A file thread row was chosen: open its file and reveal the thread. */
  readonly fileThreadOpen = output<FileThreadOpenEvent>();

  protected openFileThread(row: FileThreadRow): void {
    this.fileThreadOpen.emit({ path: row.path, threadId: row.id });
  }

  protected readonly hasDescription = computed(
    () => this.description().trim().length > 0,
  );
  protected readonly prThreads = computed(() =>
    sortThreads(
      this.threads().filter((t) => t.anchor.kind === AnchorKind.PULL_REQUEST),
    ),
  );
  /** Line and file threads in the files-pane order, then by line; threads of vanished files last. */
  protected readonly fileThreadsSorted = computed(() => {
    const order = new Map(this.filePaths().map((p, i) => [p, i]));
    const rankOf = (t: CommentThreadView): number =>
      order.get(t.anchor.path ?? "") ?? order.size;
    return sortThreads(
      this.fileThreads().filter(
        (t) => t.anchor.kind !== AnchorKind.PULL_REQUEST,
      ),
    ).sort(
      (a, b) =>
        rankOf(a) - rankOf(b) ||
        (a.anchor.startLine ?? 0) - (b.anchor.startLine ?? 0),
    );
  });
  /** Counts cover both sections, so the filter reads the same above the PR and the file comments. */
  protected readonly counts = computed(() =>
    scopeCounts([...this.prThreads(), ...this.fileThreadsSorted()]),
  );
  protected readonly visibleThreads = computed(() =>
    filterByScope(this.prThreads(), this.scope()),
  );
  protected readonly threadViews = computed(() =>
    this.visibleThreads().map((thread) => ({
      thread,
      draft: this.draftFor(thread.id),
    })),
  );
  protected readonly fileRows = computed<FileThreadRow[]>(() => {
    const available = new Set(this.filePaths());
    return filterByScope(this.fileThreadsSorted(), this.scope()).map((t) =>
      rowOf(t, available),
    );
  });
  protected readonly emptyThreadsText = computed(() => {
    if (this.prThreads().length === 0) {
      return $localize`:@@review.overview.noThreads:No pull request comments yet.`;
    }
    const scope = this.scope();
    switch (scope) {
      case ThreadScope.Active:
        return $localize`:@@review.overview.noActiveThreads:No active comments.`;
      case ThreadScope.Resolved:
        return $localize`:@@review.overview.noResolvedThreads:No resolved comments.`;
      case ThreadScope.All:
        return $localize`:@@review.overview.noThreads:No pull request comments yet.`;
      default: {
        const exhaustive: never = scope;
        return exhaustive;
      }
    }
  });

  protected draftFor(threadId: string): string {
    return this.replyDrafts()[threadId] ?? "";
  }
}
