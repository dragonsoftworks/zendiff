import { Injectable, inject, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ReviewService } from "../../../api";
import type { FileContentResponse, RevisionResponse } from "../../../api";
import { placeOutdatedThread } from "./anchor-placement";
import type { FileChange } from "./changed-files";
import {
  ContentCache,
  combine,
  contentRefs,
  failedView,
  loadingView,
} from "./review-content";
import type { ContentRef, FileView } from "./review-content";
import { ContentStatus, lineThreads } from "./review-page.model";
import type { CommentThreadView } from "./threads";
import type { Placement } from "./thread-anchoring";

/** What opening a file needs from the screen. */
export interface OpenRequest {
  readonly file: FileChange;
  readonly revision: RevisionResponse;
  readonly revisions: readonly RevisionResponse[];
  readonly latestRevisionId: string | undefined;
  readonly threads: readonly CommentThreadView[];
  /** The file shown after this one, warmed in the background. */
  readonly next: FileChange | undefined;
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
  private readonly cache = new ContentCache((ref, full) =>
    this.fetchContent(ref, full),
  );

  private readonly viewState = signal<FileView | undefined>(undefined);
  private readonly placementsState = signal<ReadonlyMap<string, Placement>>(
    new Map(),
  );

  readonly fileView = this.viewState.asReadonly();
  /** Placements of the open file's threads from older revisions, by thread id. */
  readonly placements = this.placementsState.asReadonly();

  /** Points the screen at a pull request. */
  bind(repositoryId: string, pullRequestId: number): void {
    this.repositoryId = repositoryId;
    this.pullRequestId = pullRequestId;
  }

  /** Shows nothing (the Overview is selected); a load in flight is dropped. */
  clear(): void {
    this.openSeq += 1;
    this.viewState.set(undefined);
  }

  /** Loads both sides of the file, then places older threads and warms the next file. */
  async open(request: OpenRequest): Promise<void> {
    const { file, revision, full } = request;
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
        await this.placeOutdated(request, view, seq);
        this.prefetch(request, seq);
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

  private prefetch(request: OpenRequest, seq: number): void {
    const { next, revision } = request;
    if (next === undefined) return;
    queueMicrotask(() => {
      if (seq !== this.openSeq) return;
      const refs = contentRefs(next, revision);
      for (const ref of [refs.original, refs.modified]) {
        if (ref !== undefined && !this.cache.has(ref)) {
          this.cache.load(ref).catch(() => undefined);
        }
      }
    });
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
