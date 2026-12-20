import { Injectable, computed, inject, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ReviewService } from "../../../api";
import type {
  FileContentResponse,
  PullRequestDetailResponse,
  ReviewDecision,
  RevisionResponse,
} from "../../../api";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { CLOCK } from "../../../core/shell/sync-status";
import { AppError } from "../../../shared/util/app-error";
import { errorText } from "../../../shared/util/error-text";
import {
  filterIndexed,
  group,
  headerCounts,
  indexFiles,
  isViewed,
  currentObjectId,
  parseFilter,
} from "./changed-files";
import type { FileChange } from "./changed-files";
import {
  ContentCache,
  combine,
  contentRefs,
  failedView,
  loadingView,
} from "./review-content";
import type { ContentRef, FileView } from "./review-content";
import { placeOutdatedThread } from "./thread-placement";
import { WriteKind } from "./review-writes";
import type { WriteFailure } from "./review-writes";
import {
  ContentStatus,
  EntryKind,
  ViewMode,
  anchorOf,
  anchored,
  defaultEntry,
  flatten,
  hasOverview,
  isPrLevel,
  lineThreads,
  mapThread,
  nextAfter,
  replaceComment,
  activeThreadCounts,
  pendingComment,
  pendingThread,
  replaceThread,
  viewedMarks,
  withDecision,
  withEntry,
  withFailures,
} from "./review-page.model";
import type { NewThreadSpec, SelectedEntry } from "./review-page.model";
import { Side, ThreadStatus, sortThreads } from "./threads";
import type {
  CommentThreadView,
  CommentView,
  Identity,
  ThreadAnchor,
} from "./threads";
import { OutdatedReason, PlacementKind } from "./thread-anchoring";
import type { AnchoredThread, Placement } from "./thread-anchoring";

export { ContentStatus, EntryKind, ViewMode } from "./review-page.model";
export { WriteKind } from "./review-writes";
export type { NewThreadSpec, SelectedEntry } from "./review-page.model";
export type { FileView } from "./review-content";
export type { WriteFailure } from "./review-writes";
export type { FileChange, FileGroup } from "./changed-files";
export type {
  PullRequestDetailResponse,
  RevisionResponse,
  ReviewDecision,
} from "../../../api";

/** Where the screen's load stands. */
export enum LoadStatus {
  Idle = "idle",
  Loading = "loading",
  Ready = "ready",
  Failed = "failed",
}

const PREFETCH_DELAY_MS = 0;

/** State and actions of one review screen; provided by the page, so each visit starts clean. */
@Injectable()
export class ReviewPageFacade {
  private readonly api = inject(ReviewService);
  private readonly clock = inject(CLOCK);
  private readonly switcher = inject(ConnectionSwitcher);

  private repositoryId = "";
  private pullRequestId = 0;
  private openSeq = 0;
  private tempSeq = 0;
  private failureSeq = 0;
  private readonly cache = new ContentCache((ref, full) =>
    this.fetchContent(ref, full),
  );

  private readonly statusState = signal(LoadStatus.Idle);
  private readonly errorState = signal<AppError | undefined>(undefined);
  private readonly detailState = signal<PullRequestDetailResponse | undefined>(
    undefined,
  );
  private readonly revisionsState = signal<readonly RevisionResponse[]>([]);
  private readonly latestState = signal<string | undefined>(undefined);
  private readonly filesState = signal<readonly FileChange[]>([]);
  private readonly skippedState = signal(0);
  private readonly threadsState = signal<readonly CommentThreadView[]>([]);
  private readonly marksState = signal<ReadonlyMap<string, string>>(new Map());
  private readonly draftsState = signal<ReadonlyMap<string, string>>(new Map());
  private readonly draftErrorState = signal<AppError | undefined>(undefined);
  private readonly filterState = signal("");
  private readonly modeState = signal(ViewMode.Split);
  private readonly choiceState = signal<SelectedEntry | undefined>(undefined);
  private readonly viewState = signal<FileView | undefined>(undefined);
  private readonly placementsState = signal<ReadonlyMap<string, Placement>>(
    new Map(),
  );
  private readonly failuresState = signal<readonly WriteFailure[]>([]);
  private readonly decisionPendingState = signal(false);

  readonly status = this.statusState.asReadonly();
  readonly loading = computed(() => this.status() === LoadStatus.Loading);
  /** The failed load, shown through the shared error message (a missing scope names the scope and token page). */
  readonly error = this.errorState.asReadonly();
  readonly pullRequest = this.detailState.asReadonly();
  readonly revisions = this.revisionsState.asReadonly();
  /** Id of the latest revision. */
  readonly latestRevisionId = this.latestState.asReadonly();
  readonly files = this.filesState.asReadonly();
  /** Entries the provider listed without a usable path. */
  readonly skippedFiles = this.skippedState.asReadonly();
  /** Threads with the reason of a failed reply or status change on `error` (the card shows it with Retry). */
  readonly threads = computed(() =>
    withFailures(this.threadsState(), this.failuresState()),
  );
  /** True while my decision is being sent. */
  readonly decisionPending = this.decisionPendingState.asReadonly();
  /** What the active connection's provider can do (decision options, thread status). */
  readonly capabilities = computed(() => {
    const kind = this.switcher.activeConnection()?.providerKind;
    return this.switcher.providers().find((p) => p.kind === kind)?.capabilities;
  });
  readonly decisionOptions = computed(
    () => this.capabilities()?.decisionOptions ?? [],
  );
  readonly canSetThreadStatus = computed(
    () => this.capabilities()?.threadStatus ?? false,
  );
  /** Open-thread count per file path, for the file rows. */
  readonly threadCounts = computed(() => activeThreadCounts(this.threads()));
  /** Viewed marks: path -> object id the mark was made at. */
  readonly viewed = this.marksState.asReadonly();
  readonly draftError = this.draftErrorState.asReadonly();
  readonly filterText = this.filterState.asReadonly();
  readonly mode = this.modeState.asReadonly();
  readonly fileView = this.viewState.asReadonly();
  readonly failures = this.failuresState.asReadonly();

  private readonly index = computed(() => indexFiles(this.files()));
  private readonly filtered = computed(() =>
    filterIndexed(this.index(), parseFilter(this.filterText())),
  );
  /** Files grouped as app, test, other, after the filter. */
  readonly groups = computed(() => group(this.filtered()));
  /** Filtered / total / viewed for the files header. */
  readonly counts = computed(() =>
    headerCounts(this.files(), this.filtered(), this.viewed()),
  );
  readonly overviewAvailable = computed(() =>
    hasOverview(this.pullRequest()?.description ?? "", this.threads()),
  );
  /** The chosen entry; Overview by default when it has content, else the first file. */
  readonly selected = computed<SelectedEntry>(
    () =>
      this.choiceState() ??
      defaultEntry(this.overviewAvailable(), flatten(this.groups())[0]?.path),
  );
  readonly selectedFile = computed(() => {
    const entry = this.selected();
    return entry.kind === EntryKind.File
      ? this.files().find((f) => f.path === entry.path)
      : undefined;
  });
  readonly prThreads = computed(() =>
    sortThreads(this.threads().filter(isPrLevel)),
  );
  /** File-level and line threads of the selected file, in display order. */
  readonly fileThreads = computed(() => {
    const path = this.selectedFile()?.path;
    return sortThreads(
      this.threads().filter(
        (t) => path !== undefined && t.anchor.path === path,
      ),
    );
  });
  /** Line threads of the selected file placed on the latest revision (outdated ones included). */
  readonly anchoredThreads = computed<AnchoredThread[]>(() => {
    const path = this.selectedFile()?.path;
    const latest = this.latestRevisionId() ?? "";
    if (path === undefined) return [];
    const placements = this.placementsState();
    return lineThreads(this.threads(), path).map((t) =>
      anchored(
        t,
        placements.get(t.id) ?? {
          kind: PlacementKind.Placed,
          anchor: anchorOf(t),
        },
        t.revisionId ?? latest,
      ),
    );
  });

  /** Loads the review (one GET) and the drafts, then opens the default entry. */
  async load(repositoryId: string, id: number): Promise<void> {
    this.repositoryId = repositoryId;
    this.pullRequestId = id;
    this.statusState.set(LoadStatus.Loading);
    this.errorState.set(undefined);
    try {
      const [review, drafts] = await Promise.all([
        firstValueFrom(this.api.reviewGet(repositoryId, id)),
        firstValueFrom(this.api.reviewDrafts(repositoryId, id)).catch(() => []),
      ]);
      this.detailState.set(review.pullRequest);
      this.revisionsState.set(review.revisions);
      this.latestState.set(
        review.revisionId ?? review.revisions.at(-1)?.id ?? undefined,
      );
      this.filesState.set(review.files);
      this.skippedState.set(review.skippedFiles);
      this.threadsState.set(review.threads);
      this.marksState.set(viewedMarks(review.files, review.viewed));
      this.draftsState.set(new Map(drafts.map((d) => [d.key, d.body])));
      this.statusState.set(LoadStatus.Ready);
    } catch (error) {
      this.errorState.set(AppError.from(error));
      this.statusState.set(LoadStatus.Failed);
      return;
    }
    await this.openSelected();
  }

  setFilter(text: string): void {
    this.filterState.set(text);
  }

  setMode(mode: ViewMode): void {
    this.modeState.set(mode);
  }

  toggleMode(): void {
    this.modeState.update((m) =>
      m === ViewMode.Split ? ViewMode.Unified : ViewMode.Split,
    );
  }

  /** Selects the Overview or a file and loads its content. */
  async select(entry: SelectedEntry): Promise<void> {
    this.choiceState.set(entry);
    await this.openSelected();
  }

  /** The file before / after the selected one in display order, for the header's Previous / Next. */
  readonly previousFile = computed(() => this.neighbour(-1));
  readonly nextFile = computed(() => this.neighbour(1));

  /** Selects the previous (-1) or next (1) file; no-op at the ends. */
  async step(delta: -1 | 1): Promise<void> {
    const target = delta < 0 ? this.previousFile() : this.nextFile();
    if (target !== undefined) {
      await this.select({ kind: EntryKind.File, path: target.path });
    }
  }

  private neighbour(delta: number): FileChange | undefined {
    const files = flatten(this.groups());
    const at = files.findIndex((f) => f.path === this.selectedFile()?.path);
    return at < 0 ? undefined : files[at + delta];
  }

  /** "Load anyway" for a file that was too large to show. */
  async loadAnyway(): Promise<void> {
    const file = this.selectedFile();
    if (file !== undefined) await this.openFile(file, true);
  }

  private async openSelected(): Promise<void> {
    const file = this.selectedFile();
    if (file === undefined) {
      this.openSeq += 1;
      this.viewState.set(undefined);
      return;
    }
    await this.openFile(file, false);
  }

  private latestRevision(): RevisionResponse | undefined {
    const revisions = this.revisions();
    return (
      revisions.find((r) => r.id === this.latestRevisionId()) ??
      revisions.at(-1)
    );
  }

  private async openFile(file: FileChange, full: boolean): Promise<void> {
    const revision = this.latestRevision();
    if (revision === undefined) return;
    this.openSeq += 1;
    const seq = this.openSeq;
    this.viewState.set(loadingView(file.path));
    this.placementsState.set(new Map());
    const refs = contentRefs(file, revision);
    try {
      const [original, modified] = await Promise.all([
        this.loadSide(refs.original, full),
        this.loadSide(refs.modified, full),
      ]);
      if (seq !== this.openSeq) return;
      const view = combine(file.path, original, modified);
      this.viewState.set(view);
      if (view.status === ContentStatus.Ready) {
        await this.placeOutdated(file, view, seq);
        this.prefetchAfter(file.path, seq);
      }
    } catch {
      if (seq === this.openSeq) this.viewState.set(failedView(file.path));
    }
  }

  private async loadSide(
    ref: ContentRef | undefined,
    full: boolean,
  ): Promise<FileContentResponse | undefined> {
    return ref === undefined ? undefined : this.cache.load(ref, full);
  }

  private prefetchAfter(path: string, seq: number): void {
    const next = nextAfter(this.groups(), path);
    const revision = this.latestRevision();
    if (next === undefined || revision === undefined) return;
    setTimeout(() => {
      if (seq !== this.openSeq) return;
      const refs = contentRefs(next, revision);
      for (const ref of [refs.original, refs.modified]) {
        if (ref !== undefined && !this.cache.has(ref)) {
          this.cache.load(ref).catch(() => undefined);
        }
      }
    }, PREFETCH_DELAY_MS);
  }

  /** Places the file's threads from older revisions using the file's content at their revision. */
  private async placeOutdated(
    file: FileChange,
    view: FileView,
    seq: number,
  ): Promise<void> {
    const latest = this.latestRevisionId();
    const older = lineThreads(this.threads(), file.path).filter(
      (t) => t.revisionId !== undefined && t.revisionId !== latest,
    );
    const placed = new Map<string, Placement>();
    for (const thread of older) {
      placed.set(
        thread.id,
        await placeOutdatedThread(
          thread,
          file,
          view,
          this.revisions(),
          this.cache,
        ),
      );
    }
    if (seq === this.openSeq) this.placementsState.set(placed);
  }

  private fetchContent(
    ref: ContentRef,
    full: boolean,
  ): Promise<FileContentResponse> {
    return firstValueFrom(
      this.api.reviewContent(
        this.repositoryId,
        this.pullRequestId,
        ref.path,
        ref.commit,
        ref.objectId,
        full,
      ),
    );
  }

  // ---- drafts -------------------------------------------------------------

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

  // ---- optimistic writes --------------------------------------------------

  /** Posts a new thread: shown at once as pending, confirmed silently, removed with a reason on failure (the draft stays). */
  createThread(spec: NewThreadSpec): Promise<boolean> {
    const tempId = `pending:${++this.tempSeq}`;
    const latest = this.latestRevisionId();
    const trackingId = this.files().find(
      (f) => f.path === spec.anchor.path,
    )?.trackingId;
    return this.optimistic({
      kind: WriteKind.NewThread,
      subject: spec.anchor.path ?? "",
      retry: () => this.createThread(spec),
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
            ...(spec.anchor.path !== undefined
              ? { path: spec.anchor.path }
              : {}),
            ...(spec.anchor.side !== undefined
              ? { side: spec.anchor.side }
              : {}),
            ...(spec.anchor.startLine !== undefined
              ? { startLine: spec.anchor.startLine }
              : {}),
            ...(spec.anchor.endLine !== undefined
              ? { endLine: spec.anchor.endLine }
              : {}),
            ...(latest !== undefined ? { revisionId: latest } : {}),
            ...(trackingId !== undefined ? { trackingId } : {}),
          }),
        ),
      confirm: (thread) => {
        this.threadsState.update((all) => replaceThread(all, tempId, thread));
        void this.clearDraft(spec.draftKey);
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
    return this.optimistic({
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
              ...(parentId !== undefined ? { parentId } : {}),
            },
          ),
        ),
      confirm: (comment) => {
        this.patchThread(threadId, (t) => ({
          ...replaceComment(t, tempId, comment),
          pending: false,
        }));
        void this.clearDraft(draftKey);
      },
    });
  }

  /** Changes a thread's status; shown at once, restored on failure. */
  setThreadStatus(threadId: string, status: ThreadStatus): Promise<boolean> {
    const before = this.threads().find((t) => t.id === threadId)?.status;
    return this.optimistic({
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

  /** Sets my decision; shown at once, restored on failure. */
  setDecision(decision: ReviewDecision): Promise<boolean> {
    const before = this.pullRequest()?.myDecision;
    return this.optimistic({
      kind: WriteKind.Decision,
      subject: "",
      retry: () => this.setDecision(decision),
      apply: () => {
        this.decisionPendingState.set(true);
        this.detailState.update((d) => withDecision(d, decision));
        return () => this.detailState.update((d) => withDecision(d, before));
      },
      send: () =>
        firstValueFrom(
          this.api.reviewSetDecision(this.repositoryId, this.pullRequestId, {
            decision,
          }),
        ),
      confirm: () => undefined,
      settled: () => this.decisionPendingState.set(false),
    });
  }

  /** Toggles the viewed mark of a file at its current object id. */
  toggleViewed(path: string): Promise<boolean> {
    const file = this.files().find((f) => f.path === path);
    const objectId = file === undefined ? undefined : currentObjectId(file);
    if (file === undefined || objectId === undefined) {
      return Promise.resolve(false);
    }
    const viewed = !isViewed(file, this.viewed());
    const before = this.viewed().get(path);
    return this.optimistic({
      kind: WriteKind.Viewed,
      subject: path,
      retry: () => this.toggleViewed(path),
      apply: () => {
        this.setMark(path, viewed ? objectId : undefined);
        return () => this.setMark(path, before);
      },
      send: () =>
        firstValueFrom(
          this.api.reviewSetViewed(this.repositoryId, this.pullRequestId, {
            path,
            objectId,
            viewed,
          }),
        ),
      confirm: () => undefined,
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

  private async optimistic<T>(op: {
    readonly kind: WriteKind;
    readonly subject: string;
    readonly retry: () => Promise<boolean>;
    readonly apply: () => () => void;
    readonly send: () => Promise<T>;
    readonly confirm: (result: T) => void;
    readonly settled?: () => void;
  }): Promise<boolean> {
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

  private setMark(path: string, objectId: string | undefined): void {
    this.marksState.update((m) => withEntry(m, path, objectId ?? ""));
  }
}
