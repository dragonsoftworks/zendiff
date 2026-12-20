import {
  Injectable,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from "@angular/core";
import { rxResource } from "@angular/core/rxjs-interop";
import { catchError, firstValueFrom, forkJoin, map, of } from "rxjs";
import { ReviewService } from "../../../api";
import { CLOCK } from "../../../core/shell/sync-status";
import type {
  DraftResponse,
  PullRequestDetailResponse,
  PullRequestReviewResponse,
  ReviewDecision,
  RevisionResponse,
} from "../../../api";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { AppError } from "../../../shared/util/app-error";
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
import { ReviewPageContent } from "./review-page-content.facade";
import { ReviewPageThreads } from "./review-page-threads.facade";
import { WriteKind } from "./review-writes";
import {
  EntryKind,
  anchorOf,
  anchored,
  defaultEntry,
  flatten,
  hasOverview,
  isPrLevel,
  OVERVIEW,
  lineThreads,
  prefetchOrder,
  activeThreadCounts,
  viewedMarks,
  withDecision,
  withEntry,
} from "./review-page.model";
import type { NewThreadSpec, SelectedEntry } from "./review-page.model";
import { scopeCounts, sortThreads } from "./threads";
import type { ThreadStatus } from "./threads";
import { PlacementKind } from "./thread-anchoring";
import type { AnchoredThread } from "./thread-anchoring";

export { ContentStatus, EntryKind } from "./review-page.model";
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

/** One request of the review screen; a new object fetches again, also for the same pull request. */
interface LoadParams {
  readonly repositoryId: string;
  readonly id: number;
}

interface LoadResult {
  readonly params: LoadParams;
  readonly review: PullRequestReviewResponse;
  readonly drafts: readonly DraftResponse[];
}

interface LoadSnapshot {
  readonly value: LoadResult | undefined;
  readonly request: LoadParams | undefined;
  readonly loading: boolean;
}

const samePullRequest = (a: LoadParams, b: LoadParams): boolean =>
  a.repositoryId === b.repositoryId && a.id === b.id;

/** State and actions of one review screen; provided by the page, so each visit starts clean. */
@Injectable()
export class ReviewPageFacade {
  private readonly api = inject(ReviewService);
  private readonly switcher = inject(ConnectionSwitcher);
  private readonly clock = inject(CLOCK);
  private readonly content = inject(ReviewPageContent);
  private readonly writes = inject(ReviewPageThreads);

  private readonly request = signal<LoadParams | undefined>(undefined);
  // A new request cancels the one in flight, so a slow answer for the previous pull request never lands.
  private readonly resource = rxResource<LoadResult, LoadParams | undefined>({
    params: () => this.request(),
    stream: ({ params }) =>
      forkJoin({
        review: this.api.reviewGet(params.repositoryId, params.id),
        // A draft list that fails to load is not a failed review.
        drafts: this.api
          .reviewDrafts(params.repositoryId, params.id)
          .pipe(catchError(() => of<DraftResponse[]>([]))),
      }).pipe(map(({ review, drafts }) => ({ params, review, drafts }))),
  });
  /**
   * The loaded review of the current request. While the same pull request reloads, the last one stays on
   * screen; switching to another pull request or a failed load clears it.
   */
  private readonly loaded = linkedSignal<LoadSnapshot, LoadResult | undefined>({
    source: () => ({
      value: this.resource.hasValue() ? this.resource.value() : undefined,
      request: this.request(),
      loading: this.resource.isLoading(),
    }),
    computation: ({ value, request, loading }, previous) => {
      if (value !== undefined) return value;
      const last = previous?.value;
      return loading &&
        last !== undefined &&
        request !== undefined &&
        samePullRequest(last.params, request)
        ? last
        : undefined;
    },
  });
  private readonly review = computed(() => this.loaded()?.review);

  // Keyed on each loaded result, so a reload resets optimistic state even when the answer is unchanged.
  /** Loaded pull request with my optimistic decision on top. */
  private readonly detailState = linkedSignal({
    source: this.loaded,
    computation: (loaded) => loaded?.review.pullRequest,
  });
  /** Loaded viewed marks with optimistic toggles on top. */
  private readonly marksState = linkedSignal<
    LoadResult | undefined,
    ReadonlyMap<string, string>
  >({
    source: this.loaded,
    computation: (loaded) =>
      loaded === undefined
        ? new Map()
        : viewedMarks(loaded.review.files, loaded.review.viewed),
  });
  private readonly filterState = signal("");
  private readonly choiceState = signal<SelectedEntry | undefined>(undefined);
  private readonly decisionPendingState = signal(false);

  readonly status = computed(() => {
    if (this.request() === undefined) return LoadStatus.Idle;
    if (this.resource.isLoading()) return LoadStatus.Loading;
    if (this.resource.error() !== undefined) return LoadStatus.Failed;
    return LoadStatus.Ready;
  });
  readonly loading = computed(() => this.status() === LoadStatus.Loading);
  /** True while the same review reloads and the earlier one stays on screen. */
  readonly refreshing = computed(
    () => this.loading() && this.loaded() !== undefined,
  );
  /** Epoch ms the review content last arrived, or undefined before the first load. */
  readonly loadedAt = linkedSignal<LoadResult | undefined, number | undefined>({
    source: () =>
      this.resource.hasValue() ? this.resource.value() : undefined,
    computation: (value, previous) =>
      value === undefined ? previous?.value : this.clock(),
  });
  /** The failed load, shown through the shared error message (a missing scope names the scope and token page). */
  readonly error = computed(() => {
    const error: unknown = this.resource.error();
    return error === undefined ? undefined : AppError.from(error);
  });
  readonly pullRequest = this.detailState.asReadonly();
  readonly revisions = computed<readonly RevisionResponse[]>(
    () => this.review()?.revisions ?? [],
  );
  /** Id of the latest revision. */
  readonly latestRevisionId = computed(() => {
    const review = this.review();
    return review?.revisionId ?? review?.revisions.at(-1)?.id ?? undefined;
  });
  readonly files = computed<readonly FileChange[]>(
    () => this.review()?.files ?? [],
  );
  /** Entries the provider listed without a usable path. */
  readonly skippedFiles = computed(() => this.review()?.skippedFiles ?? 0);
  /** Threads with the reason of a failed reply or status change on `error` (the card shows it with Retry). */
  readonly threads = this.writes.threads;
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
  /** Open and resolved thread counts across the whole pull request, for the footer. */
  readonly threadSummary = computed(() => scopeCounts(this.threads()));
  /** Viewed marks: path -> object id the mark was made at. */
  readonly viewed = this.marksState.asReadonly();
  readonly draftError = this.writes.draftError;
  readonly filterText = this.filterState.asReadonly();
  readonly fileView = this.content.fileView;
  readonly fileSkeleton = this.content.skeleton;
  readonly failures = this.writes.failures;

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
  /** File-level and line threads of the whole pull request, for the Overview. */
  readonly overviewFileThreads = computed(() =>
    this.threads().filter((t) => !isPrLevel(t)),
  );
  /** Paths of the changed files in files-pane order (filter ignored). */
  readonly filePaths = computed(() =>
    flatten(group(this.index().files)).map((f) => f.path),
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
    const placements = this.content.placements();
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
  constructor() {
    this.writes.connect(
      computed(() => {
        const loaded = this.loaded();
        return (
          loaded && {
            repositoryId: loaded.params.repositoryId,
            pullRequestId: loaded.params.id,
            threads: loaded.review.threads,
            drafts: loaded.drafts,
          }
        );
      }),
    );
    // When a review arrives, open the selected entry (the default one unless the user chose).
    effect(() => {
      if (this.loaded() !== undefined)
        untracked(() => void this.openSelected());
    });
  }

  /** Loads the review (one GET) and the drafts; the default entry opens when they arrive. */
  load(repositoryId: string, id: number): void {
    this.content.bind(repositoryId, id);
    this.request.set({ repositoryId, id });
  }

  setFilter(text: string): void {
    this.filterState.set(text);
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

  /**
   * Opens the entry before / after the selected one (Overview, then each file).
   * Returns false when `delta` is -1 and the selection is already first.
   */
  async walk(delta: -1 | 1): Promise<boolean> {
    const entries: SelectedEntry[] = [
      ...(this.overviewAvailable() ? [OVERVIEW] : []),
      ...flatten(this.groups()).map(
        (f): SelectedEntry => ({ kind: EntryKind.File, path: f.path }),
      ),
    ];
    const current = this.selected();
    const at = entries.findIndex(
      (e) =>
        e.kind === current.kind &&
        (e.kind === EntryKind.Overview ||
          (current.kind === EntryKind.File && e.path === current.path)),
    );
    const target = entries[at + delta];
    if (delta < 0 && at <= 0) return false;
    if (target !== undefined) await this.select(target);
    return true;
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
      this.content.clear();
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
    await this.content.open({
      file,
      revision,
      revisions: this.revisions(),
      latestRevisionId: this.latestRevisionId(),
      threads: this.threads(),
      prefetch: prefetchOrder(this.groups(), file.path),
      full,
    });
  }

  // ---- drafts and thread writes (kept in ReviewPageThreads) ---------------

  /** The saved or loaded draft text for a key; "" when none. */
  draft(key: string): string {
    return this.writes.draft(key);
  }

  saveDraft(key: string, body: string): Promise<void> {
    return this.writes.saveDraft(key, body);
  }

  /** Posts a new thread: shown at once as pending, confirmed silently, removed with a reason on failure (the draft stays). */
  createThread(spec: NewThreadSpec): Promise<boolean> {
    const trackingId = this.files().find(
      (f) => f.path === spec.anchor.path,
    )?.trackingId;
    return this.writes.createThread(spec, this.latestRevisionId(), trackingId);
  }

  /** Replies in a thread; the comment shows at once as pending. */
  reply(
    threadId: string,
    draftKey: string,
    body: string,
    parentId?: string,
  ): Promise<boolean> {
    return this.writes.reply(threadId, draftKey, body, parentId);
  }

  /** Changes a thread's status; shown at once, restored on failure. */
  setThreadStatus(threadId: string, status: ThreadStatus): Promise<boolean> {
    return this.writes.setThreadStatus(threadId, status);
  }

  /** Sends a failed write again (never automatic). */
  retry(failureId: number): Promise<boolean> {
    return this.writes.retry(failureId);
  }

  /** Sends again the failed reply or status change of a thread, or the failed write about `subject`. */
  retryFor(kind: WriteKind, subject: string): Promise<boolean> {
    return this.writes.retryFor(kind, subject);
  }

  /** The text of the failed write of `kind` about `subject`, if any. */
  failureText(kind: WriteKind, subject: string): string | undefined {
    return this.writes.failureText(kind, subject);
  }

  /** The token page of the failed write of `kind` about `subject`, if the problem sent one. */
  failureTokenUrl(kind: WriteKind, subject: string): string | undefined {
    return this.writes.failureTokenUrl(kind, subject);
  }

  dismiss(failureId: number): void {
    this.writes.dismiss(failureId);
  }

  // ---- decision and viewed marks ------------------------------------------

  /** Sets my decision; shown at once, restored on failure. */
  setDecision(decision: ReviewDecision): Promise<boolean> {
    const before = this.pullRequest()?.myDecision;
    const { repositoryId, id } = this.target();
    return this.writes.write({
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
          this.api.reviewSetDecision(repositoryId, id, { decision }),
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
    const { repositoryId, id } = this.target();
    return this.writes.write({
      kind: WriteKind.Viewed,
      subject: path,
      retry: () => this.toggleViewed(path),
      apply: () => {
        this.setMark(path, viewed ? objectId : undefined);
        return () => this.setMark(path, before);
      },
      send: () =>
        firstValueFrom(
          this.api.reviewSetViewed(repositoryId, id, {
            path,
            objectId,
            viewed,
          }),
        ),
      confirm: () => undefined,
    });
  }

  private target(): { repositoryId: string; id: number } {
    const request = this.request();
    return { repositoryId: request?.repositoryId ?? "", id: request?.id ?? 0 };
  }

  private setMark(path: string, objectId: string | undefined): void {
    this.marksState.update((m) => withEntry(m, path, objectId ?? ""));
  }
}
