import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { IconComponent } from "../../../shared/ui/icon/icon.component";
import { MarkdownComponent } from "../../../shared/ui/markdown/markdown.component";
import {
  AnchorKind,
  ThreadScope,
  ThreadStatus,
  filterByScope,
  scopeCounts,
  sortThreads,
} from "../data/threads";
import type { CommentThreadView } from "../data/threads";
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

/**
 * Presentational content for the Review "Overview" entry:
 * renders the PR description as sanitized markdown with mentions, PR-level comment threads
 * with Active/Resolved/All scope filtering, and a composer for new PR-level threads.
 */
import { TokenLinkComponent } from "../../../shared/ui/token-link.component";

@Component({
  selector: "app-pr-overview",
  imports: [
    TokenLinkComponent,
    CommentComposerComponent,
    IconComponent,
    MarkdownComponent,
    MatButtonModule,
    ThreadCardComponent,
    ThreadScopeFilterComponent,
  ],
  template: `
    <div class="overview">
      <section class="section description-section">
        <h2 class="section-title" i18n="@@review.overview.description">
          Description
        </h2>
        <div class="description-body">
          @if (hasDescription()) {
            <app-markdown [source]="description()" [mentions]="mentions()" />
          } @else {
            <p class="empty-note" i18n="@@review.overview.noDescription">
              No description provided.
            </p>
          }
        </div>
      </section>

      <section class="section threads-section">
        <div class="threads-header">
          <h2 class="section-title" i18n="@@review.overview.threads">
            Comments
          </h2>
          <app-thread-scope-filter
            [scope]="scope()"
            [counts]="counts()"
            (scopeChange)="scope.set($event)"
          />
          <span class="spacer"></span>
          @if (canComment() && !composerOpen()) {
            <button
              mat-stroked-button
              type="button"
              class="new-thread-btn"
              (click)="composerOpen.set(true)"
            >
              <svg appIcon name="message-square" [size]="14"></svg>
              <span i18n="@@review.overview.newComment">New comment</span>
            </button>
          }
        </div>

        @if (canComment() && composerOpen()) {
          <div class="new-thread-composer">
            <app-comment-composer
              [draft]="newThreadDraft()"
              [offline]="offline()"
              [sending]="newThreadSending()"
              [autoFocus]="true"
              (draftChange)="newThreadDraftChange.emit($event)"
              (submitted)="newThread.emit($event)"
              (cancelled)="composerOpen.set(false)"
            />
            @if (newThreadError(); as err) {
              <div class="error-bar" role="alert">
                <svg appIcon name="circle-alert" [size]="14"></svg>
                <span class="error-msg">{{ err }}</span>
                @if (newThreadTokenUrl(); as url) {
                  <app-token-link [url]="url" />
                }
                <button
                  mat-stroked-button
                  type="button"
                  class="retry-btn"
                  (click)="newThreadRetry.emit()"
                  i18n="@@review.overview.retry"
                >
                  Retry
                </button>
              </div>
            }
          </div>
        }

        <div class="thread-list">
          @for (thread of visibleThreads(); track thread.id) {
            <app-thread-card
              [thread]="thread"
              [canReply]="canReply()"
              [canSetStatus]="canSetStatus()"
              [statusOptions]="statusOptions()"
              [mentions]="mentions()"
              [offline]="offline()"
              [replyDraft]="draftFor(thread.id)"
              (reply)="reply.emit({ threadId: thread.id, body: $event })"
              (replyDraftChange)="
                replyDraftChange.emit({ threadId: thread.id, body: $event })
              "
              (statusChange)="
                statusChange.emit({ threadId: thread.id, status: $event })
              "
              (retry)="retry.emit(thread.id)"
            />
          } @empty {
            <p class="empty-note">{{ emptyThreadsText() }}</p>
          }
        </div>
      </section>
    </div>
  `,
  styleUrl: "./pr-overview.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrOverviewComponent {
  readonly description = input("");
  readonly threads = input<readonly CommentThreadView[]>([]);
  readonly mentions = input<Readonly<Record<string, string>>>();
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

  readonly scope = model<ThreadScope>(ThreadScope.Active);
  readonly composerOpen = model(false);

  readonly newThread = output<string>();
  readonly newThreadDraftChange = output<string>();
  readonly newThreadRetry = output<void>();
  readonly reply = output<ThreadReplyEvent>();
  readonly replyDraftChange = output<ThreadDraftEvent>();
  readonly statusChange = output<ThreadStatusEvent>();
  readonly retry = output<string>();

  protected readonly hasDescription = computed(
    () => this.description().trim().length > 0,
  );
  protected readonly prThreads = computed(() =>
    sortThreads(
      this.threads().filter((t) => t.anchor.kind === AnchorKind.PULL_REQUEST),
    ),
  );
  protected readonly counts = computed(() => scopeCounts(this.prThreads()));
  protected readonly visibleThreads = computed(() =>
    filterByScope(this.prThreads(), this.scope()),
  );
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
