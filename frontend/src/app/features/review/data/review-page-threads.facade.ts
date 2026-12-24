import {
  Injectable,
  computed,
  inject,
  linkedSignal,
  signal,
} from "@angular/core";
import type { Signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ReviewService } from "../../../api";
import type { DraftResponse } from "../../../api";
import { CLOCK } from "../../../core/shell/sync-status";
import { AppError } from "../../../shared/util/app-error";
import { errorText } from "../../../shared/util/error-text";
import { WriteKind } from "./review-writes";
import type { WriteFailure } from "./review-writes";
import {
  mapThread,
  pendingComment,
  pendingThread,
  replaceComment,
  replaceThread,
  withEntry,
  withFailures,
} from "./review-page.model";
import type { NewThreadSpec } from "./review-page.model";
import { ThreadStatus } from "./threads";
import type { CommentThreadView } from "./threads";

/** One optimistic write: shown at once, confirmed by the server, undone with a recorded failure otherwise. */
export interface OptimisticWrite<T> {
  readonly kind: WriteKind;
  readonly subject: string;
  readonly retry: () => Promise<boolean>;
  readonly apply: () => () => void;
  readonly send: () => Promise<T>;
  readonly confirm: (result: T) => void;
  readonly settled?: () => void;
}

/** What a loaded review gives the thread state. */
export interface ThreadsSeed {
  readonly repositoryId: string;
  readonly pullRequestId: number;
  readonly threads: readonly CommentThreadView[];
  readonly drafts: readonly DraftResponse[];
}

/** Threads, drafts and the failed-write list of one review screen. */
@Injectable()
export class ReviewPageThreads {
  private readonly api = inject(ReviewService);
  private readonly clock = inject(CLOCK);

  private tempSeq = 0;
  private failureSeq = 0;

  private readonly source = signal<Signal<ThreadsSeed | undefined>>(
    signal(undefined),
  );
  private readonly seed = computed(() => this.source()());
  /** Loaded threads with optimistic writes on top; a new load replaces them. */
  private readonly threadsState = linkedSignal<readonly CommentThreadView[]>(
    () => this.seed()?.threads ?? [],
  );
  /** Loaded drafts with local edits on top; a new load replaces them. */
  private readonly draftsState = linkedSignal<ReadonlyMap<string, string>>(
    () => new Map((this.seed()?.drafts ?? []).map((d) => [d.key, d.body])),
  );
  private readonly draftErrorState = signal<AppError | undefined>(undefined);
  private readonly failuresState = signal<readonly WriteFailure[]>([]);

  /** Threads with the reason of a failed reply or status change on `error` (the card shows it with Retry). */
  readonly threads = computed(() =>
    withFailures(this.threadsState(), this.failuresState()),
  );
  readonly draftError = this.draftErrorState.asReadonly();
  readonly failures = this.failuresState.asReadonly();

  /** Follows the loaded review: each new seed points the screen at its pull request and replaces threads and drafts. */
  connect(seed: Signal<ThreadsSeed | undefined>): void {
    this.source.set(seed);
  }

  private get repositoryId(): string {
    return this.seed()?.repositoryId ?? "";
  }

  private get pullRequestId(): number {
    return this.seed()?.pullRequestId ?? 0;
  }

  /** The saved or loaded draft text for a key; "" when none. */
  draft(key: string): string {
    return this.draftsState().get(key) ?? "";
  }

  /** Keeps the text locally at once and sends it to the drafts API (a blank text deletes the draft). */
  async saveDraft(key: string, body: string): Promise<void> {
    this.draftsState.update((m) => withEntry(m, key, body));
    try {
      await firstValueFrom(
        this.api.reviewSaveDraft(this.repositoryId, this.pullRequestId, key, {
          body,
        }),
      );
      this.draftErrorState.set(undefined);
    } catch (error) {
      this.draftErrorState.set(AppError.from(error));
    }
  }

  /** Posts a new thread: shown at once as pending, confirmed silently, removed with a reason on failure (the draft stays). */
  createThread(
    spec: NewThreadSpec,
    latest: string | undefined,
    trackingId: string | undefined,
  ): Promise<boolean> {
    const tempId = `pending:${++this.tempSeq}`;
    return this.write({
      kind: WriteKind.NewThread,
      subject: spec.anchor.path ?? "",
      retry: () => this.createThread(spec, latest, trackingId),
      apply: () => {
        this.threadsState.update((all) => [
          ...all,
          pendingThread(tempId, spec, this.clock(), latest),
        ]);
        return () =>
          this.threadsState.update((all) =>
            replaceThread(all, tempId, undefined),
          );
      },
      send: () =>
        firstValueFrom(
          this.api.reviewCreateThread(this.repositoryId, this.pullRequestId, {
            kind: spec.anchor.kind,
            body: spec.body,
            ...(spec.anchor.path === undefined
              ? {}
              : { path: spec.anchor.path }),
            ...(spec.anchor.side === undefined
              ? {}
              : { side: spec.anchor.side }),
            ...(spec.anchor.startLine === undefined
              ? {}
              : { startLine: spec.anchor.startLine }),
            ...(spec.anchor.endLine === undefined
              ? {}
              : { endLine: spec.anchor.endLine }),
            ...(latest === undefined ? {} : { revisionId: latest }),
            ...(trackingId === undefined ? {} : { trackingId }),
          }),
        ),
      confirm: (thread) => {
        this.threadsState.update((all) => replaceThread(all, tempId, thread));
        this.clearDraft(spec.draftKey).catch((error: unknown) =>
          console.error("Clearing the draft failed", error),
        );
      },
    });
  }

  /** Replies in a thread; the comment shows at once as pending. */
  reply(
    threadId: string,
    draftKey: string,
    body: string,
    parentId?: string,
  ): Promise<boolean> {
    const tempId = `pending:${++this.tempSeq}`;
    return this.write({
      kind: WriteKind.Reply,
      subject: threadId,
      retry: () => this.reply(threadId, draftKey, body, parentId),
      apply: () => {
        const comment = pendingComment(tempId, body, this.clock(), parentId);
        this.patchThread(threadId, (t) => ({
          ...t,
          comments: [...t.comments, comment],
          pending: true,
        }));
        return () =>
          this.patchThread(threadId, (t) => ({
            ...replaceComment(t, tempId, undefined),
            pending: false,
          }));
      },
      send: () =>
        firstValueFrom(
          this.api.reviewReply(
            this.repositoryId,
            this.pullRequestId,
            threadId,
            {
              body,
              ...(parentId === undefined ? {} : { parentId }),
            },
          ),
        ),
      confirm: (comment) => {
        this.patchThread(threadId, (t) => ({
          ...replaceComment(t, tempId, comment),
          pending: false,
        }));
        this.clearDraft(draftKey).catch((error: unknown) =>
          console.error("Clearing the draft failed", error),
        );
      },
    });
  }

  /** Changes a thread's status; shown at once, restored on failure. */
  setThreadStatus(threadId: string, status: ThreadStatus): Promise<boolean> {
    const before = this.threads().find((t) => t.id === threadId)?.status;
    return this.write({
      kind: WriteKind.Status,
      subject: threadId,
      retry: () => this.setThreadStatus(threadId, status),
      apply: () => {
        this.patchThread(threadId, (t) => ({ ...t, status, pending: true }));
        return () =>
          this.patchThread(threadId, (t) => ({
            ...t,
            status: before ?? ThreadStatus.OPEN,
            pending: false,
          }));
      },
      send: () =>
        firstValueFrom(
          this.api.reviewSetThreadStatus(
            this.repositoryId,
            this.pullRequestId,
            threadId,
            { status },
          ),
        ),
      confirm: () =>
        this.patchThread(threadId, (t) => ({ ...t, pending: false })),
    });
  }

  /** Sends a failed write again (never automatic). */
  async retry(failureId: number): Promise<boolean> {
    const failure = this.failures().find((f) => f.id === failureId);
    if (failure === undefined) return false;
    this.dismiss(failureId);
    return failure.retry();
  }

  /** Sends again the failed reply or status change of a thread, or the failed write about `subject`. */
  retryFor(kind: WriteKind, subject: string): Promise<boolean> {
    const failure = this.failures().find(
      (f) => f.kind === kind && f.subject === subject,
    );
    return failure === undefined
      ? Promise.resolve(false)
      : this.retry(failure.id);
  }

  /** The text of the failed write of `kind` about `subject`, if any. */
  failureText(kind: WriteKind, subject: string): string | undefined {
    const e = this.failures().find(
      (f) => f.kind === kind && f.subject === subject,
    )?.error;
    return e === undefined
      ? undefined
      : errorText(e.code, e.message, e.requiredScopes);
  }

  /** The token page of the failed write of `kind` about `subject`, if the problem sent one. */
  failureTokenUrl(kind: WriteKind, subject: string): string | undefined {
    return this.failures().find((f) => f.kind === kind && f.subject === subject)
      ?.error.tokenPageUrl;
  }

  dismiss(failureId: number): void {
    this.failuresState.update((all) => all.filter((f) => f.id !== failureId));
  }

  /** Runs an optimistic write of any kind (threads, decision, marks); a failure is recorded with its retry. */
  async write<T>(op: OptimisticWrite<T>): Promise<boolean> {
    const undo = op.apply();
    try {
      op.confirm(await op.send());
      return true;
    } catch (error) {
      undo();
      this.failuresState.update((all) => [
        ...all,
        {
          id: ++this.failureSeq,
          kind: op.kind,
          subject: op.subject,
          error: AppError.from(error),
          retry: op.retry,
        },
      ]);
      return false;
    } finally {
      op.settled?.();
    }
  }

  private async clearDraft(key: string): Promise<void> {
    if (this.draftsState().has(key)) await this.saveDraft(key, "");
  }

  private patchThread(
    id: string,
    update: (thread: CommentThreadView) => CommentThreadView,
  ): void {
    this.threadsState.update((all) => mapThread(all, id, update));
  }
}
