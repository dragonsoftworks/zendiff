import {
  Injectable,
  InjectionToken,
  Injector,
  LOCALE_ID,
  computed,
  effect,
  inject,
  signal,
} from "@angular/core";
import { firstValueFrom, map } from "rxjs";
import type { Observable, Subscription } from "rxjs";
import { ConnectionsService, ReviewService } from "../../../api";
import type { ConnectionResponse } from "../../../api";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { CLOCK } from "../../../core/shell/sync-status";
import { AppError } from "../../../shared/util/app-error";
import { QuickFilter, ageLabel, filterPullRequests } from "./review.model";
import type { PullRequest, PullRequestRow } from "./review.model";

export { QuickFilter } from "./review.model";
export type { PullRequest, PullRequestRow } from "./review.model";

/** Problem code of a provider that rejected the stored token (HTTP 403). */
export const TOKEN_REJECTED = "review.unauthorized";

/** Where the facade gets the open pull requests from; defaults to `GET /api/review/pull-requests`. */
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

/** Where the facade looks up the active connection (named in the Reconnect banner). */
export const ACTIVE_CONNECTION_SOURCE = new InjectionToken<
  () => Observable<ConnectionResponse[]>
>("ACTIVE_CONNECTION_SOURCE", {
  providedIn: "root",
  factory: () => {
    const injector = inject(Injector);
    // Looked up on use: a spec without HTTP never needs the service.
    return () => injector.get(ConnectionsService).connectionsList();
  },
});

/** Review inbox state: the open pull requests, the filters and the selection. */
@Injectable({ providedIn: "root" })
export class ReviewFacade {
  private readonly locale = inject(LOCALE_ID);
  private readonly source = inject(PULL_REQUEST_SOURCE);
  private readonly connections = inject(ACTIVE_CONNECTION_SOURCE);
  private readonly switcher = inject(ConnectionSwitcher);
  private readonly clock = inject(CLOCK);

  private readonly listState = signal<PullRequest[] | undefined>(undefined);
  private readonly loadedAtState = signal<number | undefined>(undefined);
  private readonly loadingState = signal(true);
  private readonly errorState = signal<AppError | undefined>(undefined);
  private readonly refreshedState = signal(false);
  private readonly connectionState = signal<ConnectionResponse | undefined>(
    undefined,
  );
  private request: Subscription | undefined;

  /** True while a request is in flight (also on refresh, when old rows stay). */
  readonly loading = this.loadingState.asReadonly();
  /** True while no list has arrived yet: the inbox shows skeleton rows. */
  readonly initialLoading = computed(
    () => this.loading() && this.listState() === undefined,
  );
  /** Epoch ms the list last arrived, or undefined before the first load. */
  readonly loadedAt = this.loadedAtState.asReadonly();
  /** The last failed load; cleared by the next success. */
  readonly error = this.errorState.asReadonly();
  /** The provider rejected the token: the rows are the last good ones. */
  readonly tokenRejected = computed(
    () => this.error()?.code === TOKEN_REJECTED,
  );
  /** The connection whose token was rejected, for the Reconnect banner. */
  readonly rejectedConnection = this.connectionState.asReadonly();
  /** Rows stay on screen but the last load failed. */
  readonly stale = computed(
    () => this.error() !== undefined && this.listState() !== undefined,
  );
  private readonly all = computed(() => this.listState() ?? []);
  /** Loaded without error and nothing is open. */
  readonly empty = computed(
    () =>
      this.listState() !== undefined &&
      this.error() === undefined &&
      this.all().length === 0,
  );
  /** Text for the footer once the list is loaded. */
  readonly statusMessage = computed(() => {
    const list = this.listState();
    if (list === undefined) {
      return "";
    }
    return this.refreshedState()
      ? $localize`:@@review.status.refreshed:Refreshed · ${list.length}:count: PRs`
      : $localize`:@@review.status.loaded:Loaded · ${list.length}:count: PRs`;
  });

  private readonly textState = signal("");
  private readonly quickState = signal<QuickFilter>(QuickFilter.All);
  private readonly selectedIdState = signal<number | undefined>(undefined);

  readonly text = this.textState.asReadonly();
  readonly quick = this.quickState.asReadonly();

  private readonly textMatches = computed(() =>
    filterPullRequests(this.all(), this.text()),
  );
  readonly allCount = computed(() => this.textMatches().length);
  readonly mineCount = computed(
    () => this.textMatches().filter((pr) => pr.mine).length,
  );
  readonly rows = computed<PullRequestRow[]>(() => {
    const quick = this.quick();
    let matches: PullRequest[];
    switch (quick) {
      case QuickFilter.All:
        matches = this.textMatches();
        break;
      case QuickFilter.Mine:
        matches = this.textMatches().filter((pr) => pr.mine);
        break;
      default: {
        const unreachable: never = quick;
        return unreachable;
      }
    }
    const now = this.loadedAt() ?? 0;
    return matches.map((pr) => ({
      ...pr,
      age: ageLabel(pr.updatedAt, now, this.locale),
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

  constructor() {
    this.load(false);
    // A connection switch reloads from scratch (skeleton rows); the first known id is not a switch.
    let previous: string | undefined;
    effect(() => {
      const id = this.switcher.activeId();
      if (id === undefined) {
        return;
      }
      if (previous !== undefined && id !== previous) {
        this.reload();
      }
      previous = id;
    });
  }

  /** Loads the list from scratch (another connection): skeleton rows until it arrives. */
  reload(): void {
    this.listState.set(undefined);
    this.loadedAtState.set(undefined);
    this.refreshedState.set(false);
    this.load(false);
  }

  /** Loads the list again, keeping the rows on screen meanwhile. */
  refresh(): void {
    this.load(true);
  }

  private load(refreshed: boolean): void {
    this.request?.unsubscribe();
    this.loadingState.set(true);
    const now = this.clock();
    this.request = this.source(now).subscribe({
      next: (list) => {
        this.listState.set(list);
        this.loadedAtState.set(now);
        this.errorState.set(undefined);
        this.connectionState.set(undefined);
        this.refreshedState.set(refreshed);
        this.loadingState.set(false);
      },
      error: (error: unknown) => {
        const failure = AppError.from(error);
        this.errorState.set(failure);
        this.loadingState.set(false);
        if (failure.code === TOKEN_REJECTED) {
          void this.findActiveConnection();
        }
      },
    });
  }

  private async findActiveConnection(): Promise<void> {
    try {
      const list = await firstValueFrom(this.connections());
      this.connectionState.set(list.find((c) => c.active));
    } catch {
      this.connectionState.set(undefined);
    }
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
