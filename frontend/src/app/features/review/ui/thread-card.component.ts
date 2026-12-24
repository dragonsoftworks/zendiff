import { DatePipe, NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from "@angular/core";
import { CdkMenuItem } from "@angular/cdk/menu";
import { DSW_BUTTON } from "../../../shared/dsw/button/button";
import { CardDirective } from "../../../shared/dsw/card/card";
import { ErrorMessageComponent } from "../../../shared/dsw/error-message/error-message.component";
import { DSW_ICON } from "../../../shared/dsw/icon/icon.component";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
import { DSW_TAG } from "../../../shared/dsw/tag/tag.component";
import { DSW_MENU } from "../../../shared/dsw/menu/menu.component";
import { CLOCK } from "../../../core/shell/sync-status";
import { adoMentionExtension } from "./ado-mention";
import { MarkdownComponent } from "../../../shared/ui/markdown/markdown.component";
import { LOCAL_ZONE } from "../../../shared/util/local-zone";
import { formatRelativeTime } from "../../../shared/util/relative-time";
import {
  ThreadStatus,
  isResolved,
  isSystemThread,
  orderComments,
} from "../data/review-ui.facade";
import type { CommentThreadView, CommentView } from "../data/review-ui.facade";
import { tickingClock } from "../../../shared/util/ticking-clock";
import { CommentComposerComponent } from "./comment-composer.component";
import { systemEventText } from "./system-event";

/** How often relative comment timestamps refresh. */
const TICK_MS = 30_000;

const DEFAULT_STATUS_OPTIONS: readonly ThreadStatus[] = [
  ThreadStatus.OPEN,
  ThreadStatus.RESOLVED,
  ThreadStatus.WONT_FIX,
];

function initialsOf(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) {
    return "?";
  }
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return `${first}${second}`.toUpperCase();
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

import { TokenLinkComponent } from "../../../shared/ui/token-link.component";

/**
 * Presentational comment thread card rendered inside Monaco view zones, file headers, or PR overview.
 * Capability-gates reply and status controls, collapses resolved threads to a one-line summary,
 * and shows optimistic pending / failed retry states without discarding reply drafts.
 */
@Component({
  selector: "app-thread-card",
  imports: [
    TokenLinkComponent,
    CommentComposerComponent,
    DatePipe,
    NgTemplateOutlet,
    MarkdownComponent,
    CardDirective,
    ErrorMessageComponent,
    DSW_BUTTON,
    DSW_ICON,
    DSW_LAYOUT,
    DSW_MENU,
    DSW_TAG,
    CdkMenuItem,
  ],
  templateUrl: "./thread-card.component.html",
  styleUrl: "./thread-card.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThreadCardComponent {
  readonly thread = input.required<CommentThreadView>();
  readonly canReply = input(false);
  readonly canSetStatus = input(false);
  readonly statusOptions = input<readonly ThreadStatus[]>(
    DEFAULT_STATUS_OPTIONS,
  );
  readonly outdated = input(false);
  readonly mentions = input<Readonly<Record<string, string>>>();
  protected readonly markdownExtensions = computed(() => [
    adoMentionExtension(this.mentions()),
  ]);
  readonly offline = input(false);
  readonly replyDraft = input("");

  readonly reply = output<string>();
  readonly statusChange = output<ThreadStatus>();
  readonly retry = output();
  readonly replyDraftChange = output<string>();

  protected readonly zone = LOCAL_ZONE;
  protected readonly ThreadStatus = ThreadStatus;
  protected readonly outdatedLabel = $localize`:@@review.threads.outdated:Outdated`;
  protected readonly sendingLabel = $localize`:@@review.threads.sending:Sending…`;
  protected readonly retryLabel = $localize`:@@review.threads.retry:Retry`;

  private readonly clock = inject(CLOCK);
  private readonly locale = inject(LOCALE_ID);
  private readonly now = tickingClock(this.clock, TICK_MS).now;

  protected readonly isSystem = computed(() => isSystemThread(this.thread()));
  protected readonly isPending = computed(() => this.thread().pending === true);
  protected readonly errorText = computed(() => this.thread().error);
  protected readonly orderedComments = computed(() =>
    orderComments(this.thread().comments),
  );
  protected readonly rootComment = computed<CommentView | undefined>(
    () => this.orderedComments()[0]?.comment,
  );
  protected readonly systemText = computed(() =>
    systemEventText(this.rootComment()?.body ?? ""),
  );
  protected readonly rootInitials = computed(() =>
    initialsOf(this.rootComment()?.author.displayName ?? ""),
  );
  protected readonly replyCount = computed(() =>
    Math.max(0, this.orderedComments().length - 1),
  );
  protected readonly rootTime = computed(() => {
    const entry = this.rootComment();
    return entry === undefined ? "" : this.relativeTime(entry.createdAt);
  });
  protected readonly currentStatusLabel = computed(() =>
    statusText(this.thread().status),
  );
  protected readonly statusMenuItems = computed(() => {
    const status = this.thread().status;
    return this.statusOptions().map((option) => ({
      option,
      label: statusText(option),
      current: option === status,
    }));
  });
  protected readonly commentViews = computed(() =>
    this.orderedComments().map((item, index) => ({
      id: item.comment.id,
      comment: item.comment,
      isReply: item.isReply,
      depth: item.depth,
      index,
      time: this.relativeTime(item.comment.createdAt),
    })),
  );
  protected readonly showStatusControl = computed(
    () =>
      this.canSetStatus() &&
      this.thread().resolvable &&
      !this.isSystem() &&
      this.statusOptions().length > 0,
  );
  protected readonly collapsible = computed(
    () => !this.isSystem() && isResolved(this.thread().status),
  );
  /** Collapses automatically when a thread resolves in place; resets on status/id change. */
  protected readonly expanded = linkedSignal<string, boolean>({
    source: () => `${this.thread().id}:${this.thread().status}`,
    computation: () => false,
  });
  protected readonly isCollapsed = computed(
    () => this.collapsible() && !this.expanded(),
  );
  /** Closes automatically once a confirmed reply arrives and no draft or error remains. */
  protected readonly replyOpen = linkedSignal<
    {
      readonly id: string;
      readonly count: number;
      readonly pending: boolean;
      readonly error: string | undefined;
      readonly draft: string;
    },
    boolean
  >({
    source: () => ({
      id: this.thread().id,
      count: this.thread().comments.length,
      pending: this.isPending(),
      error: this.errorText(),
      draft: this.replyDraft(),
    }),
    computation: (next, previous) => {
      if (next.draft.trim().length > 0 || next.error !== undefined) {
        return true;
      }
      if (previous === undefined || previous.source.id !== next.id) {
        return false;
      }
      if (next.count > previous.source.count && !next.pending) {
        return false;
      }
      return previous.value;
    },
  });

  protected relativeTime(iso: string): string {
    return formatRelativeTime(Date.parse(iso), this.now(), this.locale);
  }

  protected toggleExpanded(): void {
    this.expanded.update((open) => !open);
  }

  protected onSelectStatus(status: ThreadStatus): void {
    if (status === this.thread().status || this.isPending()) {
      return;
    }
    this.statusChange.emit(status);
  }

  protected openReply(): void {
    this.replyOpen.set(true);
  }

  protected onReplySubmit(body: string): void {
    this.reply.emit(body);
  }

  protected onReplyCancel(): void {
    this.replyOpen.set(false);
  }

  protected onRetry(): void {
    this.retry.emit();
  }
}
