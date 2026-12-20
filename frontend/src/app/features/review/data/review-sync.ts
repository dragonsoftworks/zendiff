import {
  Injectable,
  InjectionToken,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { rxResource } from "@angular/core/rxjs-interop";
import { map } from "rxjs";
import type { Observable } from "rxjs";
import { ReviewService } from "../../../api";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { CLOCK } from "../../../core/shell/sync-status";
import { AppError } from "../../../shared/util/app-error";
import type { PullRequest } from "./review.model";

/** Problem code of a provider that rejected the stored token (HTTP 403). */
export const TOKEN_REJECTED = "review.unauthorized";

/** Where the review feed gets the open pull requests from; defaults to `GET /api/review/pull-requests`. */
export const PULL_REQUEST_SOURCE = new InjectionToken<
  (now: number) => Observable<PullRequest[]>
>("PULL_REQUEST_SOURCE", {
  providedIn: "root",
  factory: () => {
    const api = inject(ReviewService);
    return () =>
      api.reviewList().pipe(
        map((list) =>
          list.map(({ createdAt, ...pr }) => ({
            ...pr,
            comments: 0,
            updatedAt: createdAt,
          })),
        ),
      );
  },
});

interface LoadParams {
  readonly seq: number;
  readonly now: number;
  readonly refreshed: boolean;
}

interface LoadResult {
  readonly list: PullRequest[];
  readonly now: number;
  readonly refreshed: boolean;
}

/** Pull request loading, last-good caching, error state, and connection-switch reloads. */
@Injectable({ providedIn: "root" })
export class ReviewSync {
  private readonly source = inject(PULL_REQUEST_SOURCE);
  private readonly switcher = inject(ConnectionSwitcher);
  private readonly clock = inject(CLOCK);

  private readonly lastGoodState = signal<LoadResult | undefined>(undefined);
  private readonly loadRequest = signal<LoadParams>({
    seq: 0,
    now: this.clock(),
    refreshed: false,
  });

  private readonly resource = rxResource<LoadResult, LoadParams>({
    params: () => this.loadRequest(),
    stream: ({ params }) =>
      this.source(params.now).pipe(
        map((list) => ({ list, now: params.now, refreshed: params.refreshed })),
      ),
  });

  private readonly result = computed(() =>
    this.resource.hasValue() ? this.resource.value() : this.lastGoodState(),
  );
  private readonly listState = computed(() => this.result()?.list);

  /** True while a request is in flight (also on refresh, when old rows stay). */
  readonly loading = this.resource.isLoading;
  /** True once at least one load has succeeded (or a last-good snapshot is retained). */
  readonly loaded = computed(() => this.listState() !== undefined);
  /** True while no list has arrived yet and no error is shown: the inbox shows skeleton rows. */
  readonly initialLoading = computed(() => this.loading() && !this.loaded());
  /** Epoch ms the list last arrived, or undefined before the first load. */
  readonly loadedAt = computed(() => this.result()?.now);
  /** The last failed load; cleared by the next reload or success. */
  readonly error = computed(() => {
    const error: unknown = this.resource.error();
    return error === undefined ? undefined : AppError.from(error);
  });
  /** The provider rejected the token: the rows are the last good ones. */
  readonly tokenRejected = computed(
    () => this.error()?.code === TOKEN_REJECTED,
  );
  /** The active connection whose token was rejected, for the Reconnect banner. */
  readonly rejectedConnection = computed(() =>
    this.tokenRejected() ? this.switcher.activeConnection() : undefined,
  );
  /** Active connection name, used for the empty-state scope label. */
  readonly activeConnectionName = computed(() => this.switcher.activeName());
  /** Rows stay on screen but the last load failed. */
  readonly stale = computed(() => this.error() !== undefined && this.loaded());
  /** Initial load failed with no cached rows to show. */
  readonly loadFailed = computed(
    () => !this.loaded() && this.error() !== undefined,
  );
  /** Loaded pull requests, or an empty array before the first load. */
  readonly list = computed(() => this.listState() ?? []);
  /** Text for the footer once the list is loaded. */
  readonly statusMessage = computed(() => {
    const res = this.result();
    if (res === undefined) return "";
    return res.refreshed
      ? $localize`:@@review.status.refreshed:Refreshed · ${res.list.length}:count: PRs`
      : $localize`:@@review.status.loaded:Loaded · ${res.list.length}:count: PRs`;
  });

  constructor() {
    effect(() => {
      if (this.resource.hasValue()) {
        this.lastGoodState.set(this.resource.value());
      }
    });
    // Reload on connection switch or when switcher.reload() fires (e.g. reconnecting the same active id).
    let previousId: string | undefined;
    let previousRevision: number | undefined;
    effect(() => {
      const id = this.switcher.activeId();
      const revision = this.switcher.revision();
      if (previousRevision !== undefined && revision !== previousRevision) {
        previousId = id;
        previousRevision = revision;
        untracked(() => this.reload());
        return;
      }
      previousRevision = revision;
      if (id === undefined) {
        return;
      }
      if (previousId !== undefined && id !== previousId) {
        untracked(() => this.reload());
      }
      previousId = id;
    });
  }

  /** Loads the list from scratch (another connection or reconnect): skeleton rows until it arrives. */
  reload(): void {
    this.lastGoodState.set(undefined);
    this.nextLoad(false);
  }

  /** Loads the list again, keeping the rows on screen meanwhile. */
  refresh(): void {
    this.nextLoad(true);
  }

  private nextLoad(refreshed: boolean): void {
    this.loadRequest.update((prev) => ({
      seq: prev.seq + 1,
      now: this.clock(),
      refreshed,
    }));
  }
}
