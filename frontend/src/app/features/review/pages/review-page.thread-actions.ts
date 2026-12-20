import { Injectable, computed, inject, signal } from "@angular/core";
import type { ReviewDecision } from "../data/review.facade";
import { ReviewPageFacade } from "../data/review-page.facade";
import { WriteKind } from "../data/review-writes";
import {
  PR_DRAFT_KEY,
  fileDraftKey,
  replyDraftKey,
} from "../data/review-page.model";
import type { Side } from "../data/threads";
import { AnchorKind } from "../data/threads";
import type {
  ThreadDraftEvent,
  ThreadReplyEvent,
  ThreadStatusEvent,
} from "../ui/pr-overview.component";
import type { ComposeAt } from "./review-page.zones";

/** Page-scoped handlers for PR-level and inline threads and the inline composer. */
@Injectable()
export class ReviewThreadActions {
  private readonly facade = inject(ReviewPageFacade);

  /** Where the inline composer sits, if open. */
  private readonly composeState = signal<ComposeAt | undefined>(undefined);
  readonly compose = this.composeState.asReadonly();
  readonly replyDrafts = computed(() =>
    Object.fromEntries(
      this.facade
        .threads()
        .map((t) => [t.id, this.facade.draft(replyDraftKey(t.id))]),
    ),
  );
  readonly threadsById = computed(
    () => new Map(this.facade.threads().map((t) => [t.id, t])),
  );
  readonly composeDraftKey = computed(() => {
    const at = this.composeState();
    const path = this.facade.selectedFile()?.path;
    return at === undefined || path === undefined
      ? ""
      : fileDraftKey(path, at.side, at.startLine);
  });

  openCompose(side: Side, startLine: number, endLine: number): void {
    this.composeState.set({ side, startLine, endLine });
  }

  closeCompose(): void {
    this.composeState.set(undefined);
  }

  newPrThread(body: string): void {
    void this.facade.createThread({
      anchor: { kind: AnchorKind.PULL_REQUEST },
      draftKey: PR_DRAFT_KEY,
      body,
    });
  }

  prThreadError(): string | undefined {
    return this.facade.failureText(WriteKind.NewThread, "");
  }

  prThreadTokenUrl(): string | undefined {
    return this.facade.failureTokenUrl(WriteKind.NewThread, "");
  }

  retryNewPrThread(): void {
    void this.facade.retryFor(WriteKind.NewThread, "");
  }

  inlineError(): string | undefined {
    const path = this.facade.selectedFile()?.path;
    return path === undefined
      ? undefined
      : this.facade.failureText(WriteKind.NewThread, path);
  }

  inlineTokenUrl(): string | undefined {
    const path = this.facade.selectedFile()?.path;
    return path === undefined
      ? undefined
      : this.facade.failureTokenUrl(WriteKind.NewThread, path);
  }

  replyTo(event: ThreadReplyEvent): void {
    void this.facade.reply(
      event.threadId,
      replyDraftKey(event.threadId),
      event.body,
    );
  }

  replyDraft(event: ThreadDraftEvent): void {
    void this.facade.saveDraft(replyDraftKey(event.threadId), event.body);
  }

  setStatus(event: ThreadStatusEvent): void {
    void this.facade.setThreadStatus(event.threadId, event.status);
  }

  retryThread(threadId: string): void {
    void this.facade.retryFor(WriteKind.Reply, threadId).then((sent) => {
      if (!sent) void this.facade.retryFor(WriteKind.Status, threadId);
    });
  }

  /** Sends the open inline composer's body; reopens the composer when the write fails. */
  async sendInline(body: string): Promise<void> {
    const at = this.composeState();
    const path = this.facade.selectedFile()?.path;
    if (at === undefined || path === undefined) return;
    this.composeState.set(undefined);
    const sent = await this.facade.createThread({
      anchor: {
        kind: AnchorKind.LINE,
        path,
        side: at.side,
        startLine: at.startLine,
        endLine: at.endLine,
      },
      draftKey: fileDraftKey(path, at.side, at.startLine),
      body,
    });
    if (!sent) this.composeState.set(at);
  }

  decide(decision: ReviewDecision): void {
    void this.facade.setDecision(decision);
  }

  retryDecision(): void {
    void this.facade.retryFor(WriteKind.Decision, "");
  }

  decisionError(): string | undefined {
    return this.facade.failureText(WriteKind.Decision, "");
  }

  decisionTokenUrl(): string | undefined {
    return this.facade.failureTokenUrl(WriteKind.Decision, "");
  }
}
