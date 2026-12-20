import { Injectable, LOCALE_ID, computed, inject, signal } from "@angular/core";
import { myDecisionIcon } from "./my-decision";
import { ReviewSync } from "./review-sync.facade";
import {
  QUICK_FILTERS,
  QuickFilter,
  ageLabel,
  filterPullRequests,
  myDecisionLabel,
  summarizeReviewers,
  updatedLabel,
} from "./review.model";
import type { PullRequestRow } from "./review.model";

export { PULL_REQUEST_SOURCE, TOKEN_REJECTED } from "./review-sync.facade";
export {
  PullRequestState,
  QUICK_FILTERS,
  QuickFilter,
  ReviewDecision,
} from "./review.model";
export type {
  PullRequest,
  PullRequestDetailResponse,
  PullRequestRow,
  QuickFilterDef,
  Reviewer,
  ReviewerSummary,
} from "./review.model";

/** Review inbox state: the open pull requests, the filters and the selection. */
@Injectable({ providedIn: "root" })
export class ReviewFacade {
  private readonly locale = inject(LOCALE_ID);
  private readonly sync = inject(ReviewSync);

  /** True while a request is in flight (also on refresh, when old rows stay). */
  readonly loading = this.sync.loading;
  /** True while no list has arrived yet and no error is shown: the inbox shows skeleton rows. */
  readonly initialLoading = this.sync.initialLoading;
  /** True while a background refresh is in flight over already-loaded rows. */
  readonly refreshing = this.sync.refreshing;
  /** Epoch ms the list last arrived, or undefined before the first load. */
  readonly loadedAt = this.sync.loadedAt;
  /** The last failed load; cleared by the next reload or success. */
  readonly error = this.sync.error;
  /** The provider rejected the token: the rows are the last good ones. */
  readonly tokenRejected = this.sync.tokenRejected;
  /** The active connection whose token was rejected, for the Reconnect banner. */
  readonly rejectedConnection = this.sync.rejectedConnection;
  /** Display name of the rejected connection's provider from metadata, when available. */
  readonly rejectedProviderName = this.sync.rejectedProviderName;
  /** Active connection name, used for the empty-state scope label. */
  readonly activeConnectionName = this.sync.activeConnectionName;
  /** Rows stay on screen but the last load failed. */
  readonly stale = this.sync.stale;
  /** Initial load failed with no cached rows to show. */
  readonly loadFailed = this.sync.loadFailed;
  /** Text for the footer once the list is loaded. */
  readonly statusMessage = this.sync.statusMessage;

  /** Loaded without error and nothing is open. */
  readonly empty = computed(
    () =>
      this.sync.loaded() &&
      this.error() === undefined &&
      this.sync.list().length === 0,
  );
  /** Loaded with open PRs, but the active text/quick filter matches none. */
  readonly filteredEmpty = computed(
    () =>
      this.sync.loaded() &&
      this.error() === undefined &&
      this.sync.list().length > 0 &&
      this.rows().length === 0,
  );

  private readonly textState = signal("");
  private readonly quickState = signal<QuickFilter>(QuickFilter.All);
  private readonly selectedIdState = signal<number | undefined>(undefined);
  private readonly scrollOffsetState = signal(0);

  readonly text = this.textState.asReadonly();
  readonly quick = this.quickState.asReadonly();
  readonly scrollOffset = this.scrollOffsetState.asReadonly();

  private readonly textMatches = computed(() =>
    filterPullRequests(this.sync.list(), this.text()),
  );
  readonly quickFilters = computed(() =>
    QUICK_FILTERS.map((f) => ({
      id: f.id,
      label: f.label(),
      count: this.textMatches().filter(f.predicate).length,
    })),
  );
  readonly rows = computed<PullRequestRow[]>(() => {
    const def =
      QUICK_FILTERS.find((f) => f.id === this.quick()) ?? QUICK_FILTERS[0];
    const matches = def
      ? this.textMatches().filter(def.predicate)
      : this.textMatches();
    const now = this.loadedAt() ?? 0;
    return matches.map((pr) => ({
      ...pr,
      age: ageLabel(pr.updatedAt, now, this.locale),
      updatedLabel: updatedLabel(pr.updatedAt, now, this.locale),
      reviewerSummary: summarizeReviewers(pr.reviewers),
      myDecisionLabel: myDecisionLabel(pr.myDecision),
      myDecisionIcon: myDecisionIcon(pr.myDecision),
    }));
  });
  /** The chosen row; when it is not in the list (or none is chosen) the first row. */
  readonly selectedId = computed(() => {
    const rows = this.rows();
    const chosen = this.selectedIdState();
    return rows.some((pr) => pr.id === chosen) ? chosen : rows[0]?.id;
  });
  readonly selected = computed(() =>
    this.rows().find((pr) => pr.id === this.selectedId()),
  );
  /** Position of the selected row in `rows`, or -1. */
  readonly selectedIndex = computed(() =>
    this.rows().findIndex((pr) => pr.id === this.selectedId()),
  );

  /** Loads the list from scratch (another connection or reconnect): skeleton rows until it arrives. */
  reload(): void {
    this.sync.reload();
  }

  /** Loads the list again, keeping the rows on screen meanwhile. */
  refresh(): void {
    this.sync.refresh();
  }

  setText(text: string): void {
    this.textState.set(text);
  }

  setQuick(quick: QuickFilter): void {
    this.quickState.set(quick);
  }

  select(id: number | undefined): void {
    this.selectedIdState.set(id);
  }

  setScrollOffset(offset: number): void {
    this.scrollOffsetState.set(Math.max(0, offset));
  }

  /** Moves the selection by `delta` rows, staying inside the list. */
  move(delta: number): void {
    const rows = this.rows();
    const next = Math.min(
      rows.length - 1,
      Math.max(0, this.selectedIndex() + delta),
    );
    this.selectedIdState.set(rows[next]?.id);
  }
}
