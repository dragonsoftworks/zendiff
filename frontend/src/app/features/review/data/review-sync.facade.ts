import { formatNumber } from "@angular/common";
import {
  Injectable,
  InjectionToken,
  LOCALE_ID,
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
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { CLOCK } from "../../../core/shell/sync-status";
import { keepPrevious } from "../../../shared/dsw/keep-previous/keep-previous";
import { AppError, safeHttpUrl } from "../../../shared/util/app-error";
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
          list.map((pr) => ({
            id: pr.id,
            title: pr.title,
            draft: pr.draft,
            state: pr.state,
            repositoryId: pr.repositoryId,
            repo: pr.repo,
            author: pr.author.displayName,
            target: pr.target,
            source: pr.source,
            comments: pr.commentCount,
            reviewers: pr.reviewers,
            updatedAt: pr.updatedAt,
            mine: pr.mine,
            awaitingMyVote: pr.awaitingMyVote,
            myDecision: pr.myDecision,
            url: safeHttpUrl(pr.url),
          })),
        ),
      );
  },
});

interface LoadParams {
  readonly seq: number;
  readonly now: number;
  readonly refreshed: boolean;
  readonly connectionId: string | undefined;
}

interface LoadResult {
  readonly list: PullRequest[];
  readonly now: number;
  readonly refreshed: boolean;
  readonly connectionId: string | undefined;
}

/** Pull request loading, per-connection caching, error state, and connection-switch reloads. */
@Injectable({ providedIn: "root" })
export class ReviewSync {
  private readonly source = inject(PULL_REQUEST_SOURCE);
  private readonly switcher = inject(ConnectionSwitcher);
  private readonly clock = inject(CLOCK);
  private readonly locale = inject(LOCALE_ID);

  private readonly cache = new Map<string, LoadResult>();
  private readonly lastGoodState = signal<LoadResult | undefined>(undefined);
  private readonly loadRequest = signal<LoadParams>({
    seq: 0,
    now: this.clock(),
    refreshed: false,
    // While the list settles, `activeId` may still be the old connection: do not tag the load with it.
    connectionId: this.switcher.loading()
      ? undefined
      : this.switcher.activeId(),
  });

  private readonly resource = rxResource<LoadResult, LoadParams>({
    params: () => this.loadRequest(),
    stream: ({ params }) =>
      this.source(params.now).pipe(
        map((list) => ({
          list,
          now: params.now,
          refreshed: params.refreshed,
          connectionId: params.connectionId,
        })),
      ),
  });

  /** Counts explicit reloads: each drops the rows kept from before it. */
  private readonly reloads = signal(0);
  private readonly kept = keepPrevious(this.resource, {
    resetOn: this.reloads,
  });

  private readonly result = computed(() => {
    const kept = this.kept();
    if (kept?.connectionId === this.loadRequest().connectionId) {
      return kept;
    }
    return this.lastGoodState();
  });
  private readonly listState = computed(() => this.result()?.list);

  /** True while a request is in flight (also on refresh, when old rows stay). */
  readonly loading = this.resource.isLoading;
  /** True once at least one load has succeeded (or a cached snapshot is shown). */
  readonly loaded = computed(() => this.listState() !== undefined);
  /** True while no list has arrived yet and no error is shown: the inbox shows skeleton rows. */
  readonly initialLoading = computed(() => this.loading() && !this.loaded());
  /** True while a background refresh is in flight over already-loaded rows. */
  readonly refreshing = computed(() => this.loading() && this.loaded());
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
  /** Display name of the rejected connection's provider from metadata, when available. */
  readonly rejectedProviderName = computed(() =>
    this.tokenRejected()
      ? this.switcher.activeProviderName() || undefined
      : undefined,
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
    const count = res.list.length;
    const formatted = formatNumber(count, this.locale);
    if (res.refreshed) {
      return count === 1
        ? $localize`:@@review.inbox.status.refreshed.one:Refreshed · 1 PR`
        : $localize`:@@review.inbox.status.refreshed:Refreshed · ${formatted}:count: PRs`;
    }
    return count === 1
      ? $localize`:@@review.inbox.status.loaded.one:Loaded · 1 PR`
      : $localize`:@@review.inbox.status.loaded:Loaded · ${formatted}:count: PRs`;
  });

  constructor() {
    effect(() => {
      if (this.resource.hasValue()) {
        const value = this.resource.value();
        if (value.connectionId === this.loadRequest().connectionId) {
          this.lastGoodState.set(value);
          // A load tagged with no id is cached by the switch effect once the active id is known:
          // `activeId` here could already be a newer connection than the one the rows belong to.
          if (value.connectionId !== undefined) {
            this.cache.set(value.connectionId, value);
          }
        }
      }
    });
    // Reload on connection switch or when switcher.reload() fires (e.g. reconnecting the same active id).
    // The reload waits for the connection list to settle: until then `activeId` is the old one
    // while the backend already answers for the new one.
    let previousId: string | undefined;
    let previousRevision: number | undefined;
    let reloadPending = false;
    effect(() => {
      const id = this.switcher.activeId();
      const revision = this.switcher.revision();
      const settling = this.switcher.loading();
      if (previousRevision !== undefined && revision !== previousRevision) {
        reloadPending = true;
      }
      previousRevision = revision;
      if (reloadPending) {
        if (settling) {
          return;
        }
        reloadPending = false;
        previousId = id;
        untracked(() => this.reload());
        return;
      }
      if (id === undefined) {
        return;
      }
      if (previousId === undefined) {
        if (settling) {
          return;
        }
        // Cache an initial load that started before activeId resolved.
        if (
          this.resource.hasValue() &&
          this.resource.value().connectionId === undefined
        ) {
          this.cache.set(id, { ...this.resource.value(), connectionId: id });
        }
      } else if (id !== previousId) {
        untracked(() => this.switchConnection(id));
      }
      previousId = id;
    });
  }

  /** Loads the list from scratch (explicit reload or reconnect): clears cache for active connection and shows skeleton rows. */
  reload(): void {
    const id = this.switcher.activeId();
    if (id !== undefined) {
      this.cache.delete(id);
    }
    this.lastGoodState.set(undefined);
    this.reloads.update((n) => n + 1);
    this.nextLoad(false, id);
  }

  /** Loads the list again, keeping the rows on screen meanwhile. */
  refresh(): void {
    this.nextLoad(true, this.switcher.activeId());
  }

  private switchConnection(id: string): void {
    const cached = this.cache.get(id);
    this.lastGoodState.set(cached);
    this.nextLoad(cached !== undefined, id);
  }

  private nextLoad(refreshed: boolean, connectionId: string | undefined): void {
    this.loadRequest.update((prev) => ({
      seq: prev.seq + 1,
      now: this.clock(),
      refreshed,
      connectionId,
    }));
  }
}
