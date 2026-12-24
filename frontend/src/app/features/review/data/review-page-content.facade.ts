import { AppError } from "../../../shared/util/app-error";
import { Injectable, inject, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ReviewService } from "../../../api";
import { FileContentKind } from "../../../api";
import type { FileContentResponse, RevisionResponse } from "../../../api";
import { placeOutdatedThread } from "./anchor-placement";
import type { FileChange } from "./changed-files";
import {
  createContentCache,
  combine,
  contentRefs,
  failedView,
  loadingView,
} from "./review-content";
import type { ContentRef, FileView } from "./review-content";
import { ContentStatus, lineThreads } from "./review-page.model";
import type { CommentThreadView } from "./threads";
import type { Placement } from "./thread-anchoring";

const PREFETCH_PARALLEL = 4;
const PREFETCH_FILE_LIMIT = 300;

const SKIPS_REST: Readonly<Record<FileContentKind, boolean>> = {
  [FileContentKind.TEXT]: false,
  [FileContentKind.BINARY]: true,
  [FileContentKind.TOO_LARGE]: true,
};

/** What opening a file needs from the screen. */
export interface OpenRequest {
  readonly file: FileChange;
  readonly revision: RevisionResponse;
  readonly revisions: readonly RevisionResponse[];
  readonly latestRevisionId: string | undefined;
  readonly threads: readonly CommentThreadView[];
  /** Files warmed in the background, in order (see `prefetchOrder`). */
  readonly prefetch: readonly FileChange[];
  /** Refetch whole (a file that was too large to show). */
  readonly full: boolean;
}

/** File content of one review screen: the diff pane's view, outdated-thread placements and next-file prefetch. */
@Injectable()
export class ReviewPageContent {
  private readonly api = inject(ReviewService);

  private repositoryId = "";
  private pullRequestId = 0;
  private openSeq = 0;
  private readonly cache = createContentCache((ref, full) =>
    this.fetchContent(ref, full),
  );

  private readonly viewState = signal<FileView | undefined>(undefined);
  private readonly skeletonState = signal(false);
  private readonly placementsState = signal<ReadonlyMap<string, Placement>>(
    new Map(),
  );

  readonly fileView = this.viewState.asReadonly();
  /**
   * True while a file loads whose content is not cached: the page hides the old diff
   * (the editor stays mounted) and shows a skeleton. A cached file keeps the old diff until the swap.
   */
  readonly skeleton = this.skeletonState.asReadonly();
  /** Placements of the open file's threads from older revisions, by thread id. */
  readonly placements = this.placementsState.asReadonly();

  /** Points the screen at a pull request. */
  bind(repositoryId: string, pullRequestId: number): void {
    this.repositoryId = repositoryId;
    this.pullRequestId = pullRequestId;
    this.openSeq += 1;
  }

  /** Shows nothing (the Overview is selected); a load in flight is dropped. */
  clear(): void {
    this.openSeq += 1;
    this.viewState.set(undefined);
    this.skeletonState.set(false);
  }

  /** Loads both sides of the file, then places older threads and warms the next file. */
  async open(request: OpenRequest): Promise<void> {
    const { file, revision, full } = request;
    this.openSeq += 1;
    const seq = this.openSeq;
    const refs = contentRefs(file, revision);
    const cached = [refs.original, refs.modified].every(
      (ref) => ref === undefined || this.cache.ready(ref),
    );
    if (full || this.viewState()?.status !== ContentStatus.Ready) {
      this.viewState.set(loadingView(file.path));
    }
    this.skeletonState.set(full || !cached);
    this.placementsState.set(new Map());
    try {
      const [original, modified] = await Promise.all([
        this.loadSide(refs.original, full),
        this.loadSide(refs.modified, full),
      ]);
      if (seq !== this.openSeq) return;
      const view = combine(file.path, original, modified, fileKey(file));
      this.viewState.set(view);
      this.skeletonState.set(false);
      if (view.status === ContentStatus.Ready) {
        await this.placeOutdated(request, view, seq);
        this.prefetch(request, seq);
      }
    } catch (error) {
      if (seq === this.openSeq) {
        this.viewState.set(failedView(file.path, AppError.from(error)));
        this.skeletonState.set(false);
      }
    }
  }

  private async loadSide(
    ref: ContentRef | undefined,
    full: boolean,
  ): Promise<FileContentResponse | undefined> {
    return ref === undefined ? undefined : this.cache.load(ref, full);
  }

  /**
   * Warms the content of the request's `prefetch` files with at most PREFETCH_PARALLEL requests in flight.
   * The cache is unbounded, so only the first PREFETCH_FILE_LIMIT files are warmed. Failures are silent;
   * the work stops when another file is opened, the screen is cleared or the pull request changes.
   */
  private prefetch(request: OpenRequest, seq: number): void {
    const files = request.prefetch.slice(0, PREFETCH_FILE_LIMIT);
    let index = 0;
    const worker = async (): Promise<void> => {
      while (seq === this.openSeq && index < files.length) {
        const file = files[index++];
        if (file !== undefined) await this.warm(file, request.revision, seq);
      }
    };
    queueMicrotask(() => {
      for (let i = 0; i < PREFETCH_PARALLEL; i++)
        worker().catch((error: unknown) =>
          console.error("Prefetch worker failed", error),
        );
    });
  }

  /** Loads the uncached sides of a file one after the other; a binary or too large side skips the rest. */
  private async warm(
    file: FileChange,
    revision: RevisionResponse,
    seq: number,
  ): Promise<void> {
    const refs = contentRefs(file, revision);
    for (const ref of [refs.original, refs.modified]) {
      if (seq !== this.openSeq) return;
      if (ref === undefined || this.cache.has(ref)) continue;
      try {
        const content = await this.cache.load(ref);
        if (SKIPS_REST[content.kind]) return;
      } catch (error) {
        // Best effort: opening the file surfaces the failure to the user.
        console.warn(`Prefetch of ${ref.path} failed`, error);
        return;
      }
    }
  }

  /** Places the file's threads from older revisions using the file's content at their revision. */
  private async placeOutdated(
    request: OpenRequest,
    view: FileView,
    seq: number,
  ): Promise<void> {
    const { file, latestRevisionId, revisions } = request;
    const older = lineThreads(request.threads, file.path).filter(
      (t) => t.revisionId !== undefined && t.revisionId !== latestRevisionId,
    );
    const placed = new Map<string, Placement>();
    for (const thread of older) {
      placed.set(
        thread.id,
        await placeOutdatedThread(thread, file, view, revisions, this.cache),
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
}

const fileKey = (file: FileChange): string =>
  `${file.path}:${file.newObjectId ?? ""}:${file.oldObjectId ?? ""}`;
